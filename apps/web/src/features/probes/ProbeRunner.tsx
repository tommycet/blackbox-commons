export function ProbeRunner({ safeCommands, onProbe, status }: { safeCommands: string[]; onProbe?: (commandHex: string) => void; status?: string }) {
  return <section className="probe">
    <header><span>Probe console</span><b>{safeCommands.length ? "Safe commands available" : "No command is eligible"}</b></header>
    <div>
      {safeCommands.length
        ? safeCommands.map((command) => <button key={command} className="probe-command" onClick={() => onProbe?.(command)}>{command}</button>)
        : <p>Confirm behavior before any probe can run.</p>}
      {status && <p className="probe-status">{status}</p>}
    </div>
  </section>;
}
