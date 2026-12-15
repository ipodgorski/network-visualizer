/** Wysuwany panel szczegółów: z prawej na komputerze, od dołu na telefonie. */
import { AnimatePresence, motion } from 'framer-motion';
import { useT } from '../../i18n/useT';
import { useSimTopology } from '../../state/useSimTopology';
import { useUi } from '../../state/uiStore';
import { DevicePanel } from './DevicePanel';
import { LinkPanel } from './LinkPanel';
import { OutsidePanel } from './OutsidePanel';
import { PacketInspector } from '../inspector/PacketInspector';

export function SidePanel() {
  const { t } = useT();
  const topo = useSimTopology();
  const selection = useUi((s) => s.selection);
  const select = useUi((s) => s.select);
  const inspected = useUi((s) => s.inspected);
  const closeInspector = useUi((s) => s.closeInspector);
  const device = selection?.type === 'device' ? topo.devices.find((d) => d.id === selection.id) : undefined;
  const link = selection?.type === 'link' ? topo.links.find((l) => l.id === selection.id) : undefined;
  const outside = selection?.type === 'outside' ? selection.id : undefined;
  const isDesktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches;

  return (
    <AnimatePresence>
      {(device || link || outside || inspected) && (
        <motion.aside
          key="panel"
          initial={isDesktop ? { x: 40, opacity: 0 } : { y: 60, opacity: 0 }}
          animate={{ x: 0, y: 0, opacity: 1 }}
          exit={isDesktop ? { x: 40, opacity: 0 } : { y: 60, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          className="absolute inset-x-0 bottom-0 z-20 h-[68%] overflow-hidden rounded-t-2xl border border-ink-600 bg-ink-900/95 shadow-2xl shadow-black/50 backdrop-blur-md lg:static lg:m-3 lg:ml-0 lg:h-auto lg:w-[400px] lg:shrink-0 lg:rounded-2xl"
        >
          <button className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-white" onClick={() => (inspected ? closeInspector() : select(null))} aria-label={t('close')}>
            <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 3l8 8M11 3l-8 8" /></svg>
          </button>
          {inspected ? (
            <PacketInspector key={inspected.packet.id} inspected={inspected} />
          ) : (
            <>
              {device && <DevicePanel key={device.id} topo={topo} device={device} />}
              {link && <LinkPanel key={link.id} topo={topo} link={link} />}
              {outside && <OutsidePanel key={outside} id={outside} />}
            </>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
