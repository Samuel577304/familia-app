import { useIonToast } from '@ionic/react';
import { useCallback } from 'react';

/** aviso curto com "Desfazer" por 5 segundos */
export function useUndo() {
  const [toast] = useIonToast();
  return useCallback((message: string, undo: () => Promise<unknown> | void) => {
    toast({ message, duration: 5000, position: 'top',
      buttons: [{ text: 'Desfazer', role: 'cancel', handler: () => { void undo(); } }] });
  }, [toast]);
}
