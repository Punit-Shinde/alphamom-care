import { useFields, field } from '../../../stores/useFields';
import { useEffect, useRef } from 'react';
import { isOnDeviceOcrSupported, onShareIntent, takeSharedFiles } from '../../../ai/native/CareAssistNative';
import { setAiState } from '../../../ai/store';
import { t, type Language } from '../../../i18n/translations';
import { showAppAlert } from '../../CommonUI';
import { filesToPages, pickScanPages, pickScanPagesFrom, type ScanResult, type ScanSource } from '../ScanStudio';

/**
 * The chat's scan: pick photos or a PDF (or receive them from "Share > AlphaMom Care"), open the
 * scan screen, and hold what she chose until she sends it, with her own words if she types some.
 */
export function useScanFlow(lang: Language, opts: { open: boolean; scanRequest: boolean; onDirect: (r: ScanResult) => void }) {
  const [{ studio }, { studio: setStudio }] = useFields(() => ({ studio: field<{ uris: string[]; direct: boolean } | null>(null) }));
  /** What she chose on the scan screen, waiting above the box for her words or a tap. */
  const [{ attachment }, { attachment: setAttachment }] = useFields(() => ({ attachment: field<ScanResult | null>(null) }));
  const directRef = useRef(opts.onDirect);
  useEffect(() => {
    directRef.current = opts.onDirect;
  });

  /** With a source (the chat's "+" menu) it goes straight there; without, it asks which. */
  const start = async (direct = false, source?: ScanSource) => {
    if (!isOnDeviceOcrSupported()) {
      showAppAlert({ title: t(lang, 'scanBillBtn'), message: t(lang, 'scanUnsupported') });
      return;
    }
    const uris = await (source ? pickScanPagesFrom(lang, source) : pickScanPages(lang));
    if (uris.length) setStudio({ uris, direct });
  };

  // "Scan prescription or bill" from the Add medicine form: straight to the picker, medicines only
  useEffect(() => {
    if (!opts.open || !opts.scanRequest) return;
    setAiState({ scanRequest: false });
    void Promise.resolve().then(() => start(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.open, opts.scanRequest]);

  // A photo or PDF shared into the app opens Alphi's scan screen with it
  useEffect(() => {
    const take = async () => {
      const files = takeSharedFiles();
      if (!files.length) return;
      const pages = await filesToPages(files);
      if (!pages.length) return;
      setAiState({ chatOpen: true });
      setStudio({ uris: pages, direct: false });
    };
    void take();
    return onShareIntent(() => void take());
  }, [setStudio]);

  const done = (r: ScanResult) => {
    const direct = studio?.direct;
    setStudio(null);
    if (direct) directRef.current(r);
    else setAttachment(r);
  };

  return { studio, attachment, setAttachment, start, done, close: () => setStudio(null) };
}
