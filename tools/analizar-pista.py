#!/usr/bin/env python3
# Analiza una pista grabada de ULTOR (WAV de DOSBox 22050 Hz estéreo):
#  - RMS por medio segundo (deteccion de musica/silencio)
#  - autocorrelacion para el periodo del bucle (la cancion se repite)
#  - punto de inicio s0 (donde la señal se vuelve periodica)
#  - recorte de UNA vuelta completa [s0, s0+T] como bucle limpio
# Uso: python3 analizar-pista.py <pista.wav> [--rango 30..240] [--sin-bucle]
import sys, json, wave
import numpy as np

def cargar(ruta):
    w = wave.open(ruta)
    n = w.getnframes()
    data = np.frombuffer(w.readframes(n), dtype=np.int16).reshape(-1, w.getnchannels()).astype(np.float64)
    w.close()
    return data.mean(axis=1), w.getframerate()

def rms_segs(mono, sr, paso=0.5):
    k = int(sr * paso)
    out = []
    for i in range(0, len(mono) - k, k):
        out.append(float(np.sqrt((mono[i:i+k] ** 2).mean())))
    return out

def autocorr_periodo(x, sr, rango=(10, 240)):
    """periodo de repeticion en segundos via autocorrelacion FFT (submuestreo a 2205 Hz)"""
    ds = max(1, sr // 2205)
    y = x[::ds].astype(np.float64)
    y -= y.mean()
    n = len(y)
    if n < 2 ** 16:
        return None
    nfft = 1 << (n * 2 - 1).bit_length()
    F = np.fft.rfft(y, nfft)
    ac = np.fft.irfft(F * np.conj(F), nfft)[:n]
    # correccion del sesgo de solape (señal casi estacionaria): ac ~ E[x(t)x(t+tau)]
    ac = ac / np.maximum(n - np.arange(n), 1)
    lo, hi = int(rango[0] * 2205), int(rango[1] * 2205)
    if hi >= n:
        hi = n - 1
    lag = lo + int(np.argmax(ac[lo:hi]))
    return lag / 2205, float(ac[lag])

def inicio_periodico(x, sr, T, L=2.0):
    """primer t donde x[t:t+L] ~ x[t+lag:t+lag+L] para algun lag cercano a T
    (el FM de sbfmdrv tiene jitter de tempo entre vueltas: se busca el mejor
    alineamiento en T +- 1.5 s en vez de exigir el lag exacto)"""
    ds = 8  # diezmado para la busqueda (la musica FM no necesita 22 kHz)
    xs = x[::ds].astype(np.float64)
    ssr = sr / ds
    k = int(ssr * L)
    paso = int(ssr * 0.5)
    Tk = int(ssr * T)
    margen = int(ssr * 1.5)
    n = len(xs)
    for t in range(0, n - Tk - margen - k, paso):
        a = xs[t:t + k]
        na = float(np.sqrt((a * a).sum()))
        if na < 1e-6:
            continue
        b0 = t + Tk - margen
        if b0 < 0 or b0 + 2 * margen + k > n:
            continue
        b = xs[b0:b0 + 2 * margen + k]
        nfft = 1 << (len(a) + len(b) - 1).bit_length()
        Fa = np.fft.rfft(a, nfft)
        Fb = np.fft.rfft(b, nfft)
        cc = np.fft.irfft(Fa * np.conj(Fb), nfft)
        # cc[i] ~ sum a[j]*b[i+j]: el lag absoluto es Tk-margen+i
        i = int(np.argmax(cc[:2 * margen]))
        vent = b[i:i + k]
        nb = float(np.sqrt((vent * vent).sum()))
        if nb < 1e-6:
            continue
        c = float(cc[i] / (na * nb))
        if c > 0.7:
            return t / ssr
    return None

def segmentos_musica(rms, paso, umbral=300):
    """intervalos [inicio, fin) en segundos con RMS sostenido > umbral"""
    segs, ini = [], None
    for i, r in enumerate(rms):
        if r > umbral and ini is None:
            ini = i
        elif r <= umbral and ini is not None:
            if (i - ini) * paso >= 2.0:
                segs.append((ini * paso, i * paso))
            ini = None
    if ini is not None and (len(rms) - ini) * paso >= 2.0:
        segs.append((ini * paso, len(rms) * paso))
    return segs

def bucle_por_envolvente(x, sr, T, desde=0.0):
    """Respaldo cuando la correlacion de forma de onda no encuentra s0: el
    OPL2 resetea la fase de sus operadores en cada vuelta y las formas de
    onda no correlacionan, pero la ENVOLVENTE de energia si. Devuelve
    (inicio, periodo_real) de un bucle, o None.
    Busca la primera subida fuerte de envolvente tras `desde` como inicio s0_1
    y luego el mismo patron en s0_1+T+-10 s (correlacion de envolventes) para
    el inicio s0_2 de la vuelta siguiente."""
    k = sr // 100
    env = np.sqrt(np.array([(x[i * k:(i + 1) * k] ** 2).mean() for i in range(0, len(x) // k - 1)]))
    esr = 100.0
    # primer onset fuerte a partir de `desde`
    t0 = max(0, int((desde - 2) * esr))
    der = np.diff(env[t0:t0 + int(15 * esr)])
    umbral = max(300, float(np.percentile(np.abs(der), 90)))
    i0 = None
    for i, d in enumerate(der):
        if d > umbral:
            i0 = i + 1
            break
    if i0 is None:
        return None
    s0_1 = (t0 + i0) / esr
    # mismo patron en s0_1 + T +- 10 s
    a = env[int((s0_1 - 3) * esr):int((s0_1 + 25) * esr)]
    na = np.sqrt((a * a).sum())
    if na < 1e-6:
        return None
    b0 = int((s0_1 + T - 10) * esr)
    b = env[b0:b0 + int(48 * esr)]
    nfft = 1 << (len(a) + len(b) - 1).bit_length()
    Fa = np.fft.rfft(a, nfft)
    Fb = np.fft.rfft(b, nfft)
    cc = np.fft.irfft(Fa * np.conj(Fb), nfft)
    margen = int(10 * esr)
    i = int(np.argmax(cc[:2 * margen]))
    vent = b[i:i + len(a)]
    nb = np.sqrt((vent * vent).sum())
    if nb < 1e-6:
        return None
    c = float(cc[i] / (na * nb))
    if c < 0.6:
        return None
    s0_2 = (b0 + i) / esr
    return s0_1, s0_2 - s0_1, c

def main():
    ruta = sys.argv[1]
    # argumentos: [--rango 30..240] [--desde N] [--sin-bucle]
    rango = (30.0, 240.0)
    desde = None
    sin_bucle = False
    args = sys.argv[2:]
    for i, a in enumerate(args):
        if a.startswith('--rango'):
            spec = a.split('=', 1)[1] if '=' in a else args[i + 1]
            lo, hi = spec.split('..')
            rango = (float(lo), float(hi))
        elif a == '--desde':
            desde = float(args[i + 1])
        elif a == '--sin-bucle':
            sin_bucle = True
    mono, sr = cargar(ruta)
    dur = len(mono) / sr
    print(ruta, 'duracion %.1f s, sr %d' % (dur, sr))
    rms = rms_segs(mono, sr)
    segs = segmentos_musica(rms, 0.5)
    print('segmentos con musica:', ['%.0f-%.0f' % s for s in segs])
    seg_largo = max(segs, key=lambda s: s[1] - s[0]) if segs else None
    if desde is not None and seg_largo is not None:
        # restringir el analisis a partir de `desde` (p.ej. la zona de crowley
        # tras la muerte por tiempo en una grabacion larga)
        seg_largo = (max(desde, seg_largo[0]), seg_largo[1])
    # autocorrelacion sobre el segmento de musica MAS LARGO (la cola con el
    # bucle; la cabeza arrastra jerrylee/baserhap/darkmoon cuyos sub-bucles
    # internos confunden el periodo del bucle que nos interesa)
    if seg_largo and not sin_bucle:
        s0, s1 = seg_largo
        T, conf = autocorr_periodo(mono[int(s0 * sr):int(s1 * sr)], sr, rango) or (None, 0)
        print('analizando el segmento %.0f-%.0f s' % (s0, s1))
    elif sin_bucle:
        T, conf = None, 0
    else:
        T, conf = autocorr_periodo(mono, sr, rango) or (None, 0)
    print('periodo de repeticion: %.1f s (confianza %.2f)' % (T or -1, conf))
    info = {'ruta': ruta, 'dur': dur, 'sr': sr, 'segmentos': segs, 'periodo': T, 'confianza': conf}
    if T:
        base = int((seg_largo[0] if seg_largo else 0.0) * sr)
        s0 = inicio_periodico(mono[base:], sr, T)
        if s0 is not None:
            s0 += base / sr
        print('inicio periodico s0: %.1f s' % (s0 if s0 is not None else -1))
        info['s0'] = s0
        if s0 is None:
            # respaldo por envolvente (el OPL2 resetea fases entre vueltas y la
            # forma de onda no correlaciona aunque la cancion si se repita)
            env = bucle_por_envolvente(mono, sr, T, desde=(seg_largo[0] if seg_largo else 0.0))
            if env:
                s0, T_real, c = env
                print('bucle por envolvente: s0=%.1f s, periodo=%.1f s (c=%.2f)' % (s0, T_real, c))
                a, b = int(s0 * sr), int((s0 + T_real) * sr)
                salida = ruta.replace('.wav', '-bucle.wav')
                w = wave.open(salida, 'w')
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
                w.writeframes(np.clip(mono[a:b], -32768, 32767).astype(np.int16).tobytes())
                w.close()
                print('bucle guardado:', salida, '(%.1f s)' % T_real)
                info['s0'] = s0
                info['periodo'] = T_real
                info['bucle'] = salida
        if s0 is not None and 'bucle' not in info:
            a, b = int(s0 * sr), int((s0 + T) * sr)
            salida = ruta.replace('.wav', '-bucle.wav')
            w = wave.open(salida, 'w')
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
            w.writeframes(np.clip(mono[a:b], -32768, 32767).astype(np.int16).tobytes())
            w.close()
            print('bucle guardado:', salida, '(%.1f s)' % T)
            info['bucle'] = salida
    elif segs:
        # sin repeticion: la cancion suena una vez -> recortar el segmento MAS
        # LARGO (las pistas de menu/muerte/final arrastran la musica previa)
        # con 0.3 s de margen a cada lado
        s0, s1 = max(segs, key=lambda s: s[1] - s[0])
        a = max(0, s0 - 0.3)
        b = min(dur, s1 + 0.3)
        salida = ruta.replace('.wav', '-una.wav')
        w = wave.open(salida, 'w')
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        ia, ib = int(a * sr), int(b * sr)
        w.writeframes(np.clip(mono[ia:ib], -32768, 32767).astype(np.int16).tobytes())
        w.close()
        print('cancion unica guardada:', salida, '(%.1f-%.1f s)' % (a, b))
        info['una'] = salida
    with open(ruta.replace('.wav', '.json'), 'w') as f:
        json.dump(info, f, indent=1)

if __name__ == '__main__':
    main()
