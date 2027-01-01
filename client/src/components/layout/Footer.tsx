import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="border-t border-[rgba(34,35,33,0.1)] bg-[#222321] py-16 text-[#EAE3D7]">
      <div className="mx-auto grid max-w-[1320px] gap-10 px-6 sm:px-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <span className="font-display text-3xl font-semibold tracking-tight text-[#FFFFFF]">
            PlayNexa<span className="text-[#A88962]">.</span>
          </span>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#A7A198]">
            Where Every Game Finds Its Place. India’s multi-facility sports discovery, court reservation, and digital QR access marketplace—launching across Hyderabad, Telangana.
          </p>
          <p className="mt-5 text-xs text-[#A7A198]">
            Jubilee Hills, Hyderabad, Telangana 500033 · concierge@playnexa.com
          </p>
        </div>

        <div>
          <p className="eyebrow">Marketplace</p>
          <ul className="mt-4 space-y-2.5 text-sm text-[#EAE3D7]/85">
            <li><Link to="/discover" className="hover:text-[#A88962]">Discover Hyderabad</Link></li>
            <li><Link to="/sports" className="hover:text-[#A88962]">Sports Categories</Link></li>
            <li><Link to="/facilities" className="hover:text-[#A88962]">Bookable Venues</Link></li>
            <li><Link to="/memberships" className="hover:text-[#A88962]">Memberships</Link></li>
          </ul>
        </div>

        <div>
          <p className="eyebrow">Venue Partners</p>
          <ul className="mt-4 space-y-2.5 text-sm text-[#EAE3D7]/85">
            <li><Link to="/become-a-partner" className="hover:text-[#A88962]">Become a Partner</Link></li>
            <li><Link to="/about" className="hover:text-[#A88962]">About PlayNexa</Link></li>
            <li><Link to="/contact" className="hover:text-[#A88962]">Contact</Link></li>
          </ul>
        </div>

        <div>
          <p className="eyebrow">Account Access</p>
          <ul className="mt-4 space-y-2.5 text-sm text-[#EAE3D7]/85">
            <li><Link to="/login" className="hover:text-[#A88962]">Sign In</Link></li>
            <li><Link to="/register" className="hover:text-[#A88962]">Get Started</Link></li>
            <li><Link to="/dashboard" className="hover:text-[#A88962]">My Bookings &amp; QR</Link></li>
            <li><Link to="/ai-assistant" className="hover:text-[#A88962]">PlayNexa AI</Link></li>
          </ul>
        </div>
      </div>

      <div className="mx-auto mt-12 flex max-w-[1320px] flex-wrap items-center justify-between gap-4 border-t border-white/10 px-6 pt-6 text-xs text-[#A7A198] sm:px-10">
        <span>© {new Date().getFullYear()} PlayNexa Sports Technologies. Hyderabad, India.</span>
        <span>Verified Cashfree Settlements · Non-PII HMAC QR Passes</span>
      </div>
    </footer>
  );
}
