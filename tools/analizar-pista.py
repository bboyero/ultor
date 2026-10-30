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

def inicio_periodico(x, sr, T, L=4.0):
    """primer t donde x[t:t+L] ~ x[t+T:t+T+L] (la cancion empezo a repetirse)"""
    k = int(sr * L)
    Tk = int(sr * T)
    paso = int(sr * 0.5)
    mejor = None
    for t in range(0, len(x) - Tk - k, paso):
        a = x[t:t+k]; b = x[t+Tk:t+Tk+k]
        denom = np.sqrt((a * a).sum() * (b * b).sum())
        c = float((a * b).sum() / max(denom, 1e-9))
        if c > 0.85:
            mejor = t / sr
            break
    return mejor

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

def main():
    ruta = sys.argv[1]
    mono, sr = cargar(ruta)
    dur = len(mono) / sr
    print(ruta, 'duracion %.1f s, sr %d' % (dur, sr))
    rms = rms_segs(mono, sr)
    segs = segmentos_musica(rms, 0.5)
    print('segmentos con musica:', ['%.0f-%.0f' % s for s in segs])
    T, conf = autocorr_periodo(mono, sr) or (None, 0)
    print('periodo de repeticion: %.1f s (confianza %.2f)' % (T or -1, conf))
    info = {'ruta': ruta, 'dur': dur, 'sr': sr, 'segmentos': segs, 'periodo': T, 'confianza': conf}
    if T:
        s0 = inicio_periodico(mono, sr, T)
        print('inicio periodico s0: %.1f s' % (s0 if s0 is not None else -1))
        info['s0'] = s0
        if s0 is not None:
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
