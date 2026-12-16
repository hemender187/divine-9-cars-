import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { Button } from '@/components/ui';
import { downloadCarReport } from '@/api/cars';
import { friendlyError } from '@/lib/supabase';
import { useApp } from '@/context/AppContext';

/** Downloads the car report PDF (works for the car's seller and for staff). */
export function ReportButton({ carId, label = 'Report', variant = 'outline', className }: { carId: string; label?: string; variant?: 'outline' | 'ghost' | 'accent' | 'primary'; className?: string }) {
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <Button size="sm" variant={variant} className={className} loading={busy} title="Download car report (PDF)"
      onClick={async () => { setBusy(true); try { await downloadCarReport(carId); } catch (e) { notify(friendlyError(e), 'error'); } finally { setBusy(false); } }}>
      <FileDown className="h-4 w-4" aria-hidden />{label && <span>{label}</span>}
    </Button>
  );
}
