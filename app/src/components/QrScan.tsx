import { IonButton, IonButtons, IonContent, IonHeader, IonModal, IonTitle, IonToolbar } from '@ionic/react';
import { useEffect, useRef, useState } from 'react';

/** câmera lendo QR (biblioteca qr-scanner carregada só quando abre) */
export function QrScan({ open, onClose, onRead }: { open: boolean; onClose: () => void; onRead: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open || !ready || !video.current) return;
    setErr('');
    let stop = () => {};
    let done = false;
    import('qr-scanner').then(({ default: QrScanner }) => {
      if (done || !video.current) return;
      const sc = new QrScanner(video.current, (r) => { if (!done) { done = true; sc.stop(); onRead(r.data); } },
        { preferredCamera: 'environment', highlightScanRegion: true, highlightCodeOutline: true, maxScansPerSecond: 8 });
      stop = () => { sc.stop(); sc.destroy(); };
      sc.start().catch(() => setErr('Não consegui abrir a câmera. Libere o acesso à câmera para este app e tente de novo.'));
    });
    return () => { done = true; stop(); };
  }, [open, ready, onRead]);

  return (
    <IonModal isOpen={open} onDidPresent={() => setReady(true)} onDidDismiss={() => { setReady(false); onClose(); }} className="sheet">
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={onClose}>Cancelar</IonButton></IonButtons>
          <IonTitle>Nota fiscal</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <div className="qr-box">
          <video ref={video} playsInline muted />
        </div>
        <p className="footnote" style={{ textAlign: 'center' }}>
          {err || 'Aponte para o QR code no pé da nota (NFC-e).'}
        </p>
      </IonContent>
    </IonModal>
  );
}
