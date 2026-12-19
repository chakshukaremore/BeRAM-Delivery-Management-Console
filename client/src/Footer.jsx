import pkg from '../package.json'

const NAV = {
  admin: [['overview', 'Overview'], ['analytics', 'Analytics'], ['live-map', 'Live map'], ['create-order', 'Create order'], ['orders', 'Orders']],
  rider: [['status', 'My status'], ['active-orders', 'Active orders'], ['delivered', 'Delivered']],
}

export default function Footer({ role }) {
  return (
    <footer>
      <div className="footer-grid">
        <section>
          <div className="brand"><span className="logo">B</span><strong>BeRAM</strong></div>
          <p>Smarter Deliveries. Better Operations.</p>
        </section>
        <section>
          <h3>About BeRAM</h3>
          <p>BeRAM Delivery Management Console lets operations teams place orders, assign the nearest available rider and follow deliveries live.</p>
        </section>
        <section>
          <h3>Support / Contact</h3>
          <p>Questions or problems? Please contact your BeRAM administrator.</p>
        </section>
        <nav aria-label="Dashboard navigation">
          <h3>Dashboard</h3>
          {NAV[role].map(([id, text]) => <a key={id} href={`#${id}`}>{text}</a>)}
        </nav>
      </div>
      <div className="footer-bottom">
        <span>© 2026 BeRAM Delivery Management</span>
        <span>Version {pkg.version}</span>
      </div>
    </footer>
  )
}
