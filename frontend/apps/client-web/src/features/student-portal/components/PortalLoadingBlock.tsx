export function PortalLoadingBlock({ label }: { label: string }) {
  return (
    <div className="sc-card sc-loading" role="status">
      <span className="sc-loading-pulse" aria-hidden="true" />
      <p>{label}</p>
    </div>
  )
}
