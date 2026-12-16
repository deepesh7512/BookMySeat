import "./legal.css";
export default function Legal(){return (
  <div>
          <div className="legal-topbar">
            <div className="legal-topbar__inner">
              <a className="legal-brand-link" href="./index.html"><img src="./assets/bustrip-mark.svg" alt="" /><span>BusTrip</span></a>
              <a className="legal-home-link" href="./index.html">← Back to BusTrip</a>
            </div>
          </div>
          <header className="legal-hero">
            <div className="legal-hero__inner">
              <span className="legal-eyebrow">Legal &amp; support</span>
              <h1>Clear information for every journey.</h1>
              <p>Review BusTrip’s terms, privacy practices, cancellation policy and company contacts in one place.</p>
              <div className="legal-hero__meta"><span>BusTrip policies</span><span>Updated 2 December 2026</span></div>
            </div>
          </header>
          <main className="legal-layout">
            <aside className="legal-toc" aria-label="Legal page navigation">
              <p className="legal-toc__title">On this page</p>
              <nav aria-label="Legal sections">
                <a href="#terms">Terms of Use</a>
                <a href="#privacy">Privacy Policy</a>
                <a href="#cancellation">Cancellation &amp; Refunds</a>
                <a href="#contact">Company &amp; Contacts</a>
              </nav>
            </aside>
            <div className="legal-document">
              <div className="legal-notice"><span className="legal-notice__icon" aria-hidden="true">i</span><div><strong>Platform and transport service</strong><br />BusTrip provides booking and trip-management tools. Bus operators provide the transport service and are responsible for operating the journey.</div></div>
              <section id="terms" className="legal-section">
                <span className="legal-section__eyebrow">01 · Using BusTrip</span>
                <h2>Terms of Use</h2>
                <p>By using BusTrip, you agree to use the booking, ticket, PNR and operations features for their intended purpose. Provide accurate account, passenger and contact details, keep your PNR and login credentials private, and follow the bus operator’s boarding instructions.</p>
                <p>A booking is subject to the ticket status and trip details shown in the app or website. Bus operators are responsible for their buses, schedules, fares, seat availability, boarding and journey operations. Operators and conductors must use passenger and booking details only to operate, support and complete the relevant journey.</p>
                <p>For a booking or trip issue, contact the Help Desk with your PNR where available.</p>
              </section>
              <section id="privacy" className="legal-section">
                <span className="legal-section__eyebrow">02 · Your information</span>
                <h2>Privacy Policy</h2>
                <h3>Information used</h3>
                <p>Depending on how you use the service, BusTrip handles account details such as name, mobile number and email; trip searches and selected routes; passenger and seat details; PNR and booking status; and payment method, payment status or transaction reference.</p>
                <h3>Why it is used and who receives it</h3>
                <p>This information is used to sign in, search trips, create and display bookings, support passengers, and operate scheduled journeys. Relevant booking and passenger details may be shared with the bus operator and assigned conductor for the booked journey. Data is stored in Supabase. When a live payment gateway is used, that provider processes payment details and may return a transaction reference and payment status; the provider’s own privacy terms also apply.</p>
                <h3>Payment channel notice</h3>
                <p>The website checkout currently states that payment is not collected on the website and shares the selected payment method with the bus operator. The Android customer app’s UPI test flow is a demo and does not collect real UPI money. Use a live gateway only when the checkout explicitly offers that live payment flow.</p>
                <h3>Retention and requests</h3>
                <p>The stated platform data-retention period is up to three months. To request access, correction or deletion of your information, or to raise a privacy concern, use the grievance or Help Desk contacts below.</p>
              </section>
              <section id="cancellation" className="legal-section">
                <span className="legal-section__eyebrow">03 · Booking changes</span>
                <h2>Cancellation &amp; Refund Policy</h2>
                <ul>
                  <li>Customers may request cancellation until 6 hours before the scheduled departure.</li>
                  <li>A 50% refund of the ticket fare is eligible only when cancellation is made at least 48 hours before the journey date.</li>
                  <li>If cancelled less than 48 hours before the journey but at least 6 hours before departure, no refund is due.</li>
                  <li>Within 6 hours of departure, customer cancellation is unavailable. Completed journeys cannot be cancelled.</li>
                  <li>Refunds apply only to amounts actually paid. Unpaid or pending bookings have no collected amount to refund.</li>
                </ul>
                <p>If a trip is cancelled or changed by the operator, contact the Help Desk for assistance.</p>
              </section>
              <section id="contact" className="legal-section">
                <span className="legal-section__eyebrow">04 · Get in touch</span>
                <h2>Company &amp; Grievance Contacts</h2>
                <div className="legal-contact-grid">
                  <article className="legal-contact-card">
                    <h3>Company</h3>
                    <span className="legal-contact-label">Platform developer</span><p>Sukanya IT Support</p>
                    <span className="legal-contact-label">Founder</span><p>Deepesh Tiwari</p>
                  </article>
                  <article className="legal-contact-card">
                    <h3>Office address</h3>
                    <address><img className="india-flag" src="./assets/india-flag.svg" alt="India" />Below ICICI Bank, Beohari, Dist.- Shahdol, (M.P.) - 484771</address>
                  </article>
                  <article className="legal-contact-card">
                    <h3>Grievance contact</h3>
                    <p><strong>Divyanand Pandey</strong><br />Co-founder<br /><a className="contact" href="tel:+919575851501">+91 95758 51501</a></p>
                  </article>
                  <article className="legal-contact-card">
                    <h3>Help Desk</h3>
                    <p><a className="contact" href="tel:+919691532315">+91 96915 32315</a><br /><a className="contact" href="mailto:ddz.jsn@gmail.com">ddz.jsn@gmail.com</a></p>
                  </article>
                </div>
              </section>
              <p className="legal-updated">Policy information last updated: 2 December 2026.</p>
            </div>
          </main>
          <footer className="site-footer" aria-label="BusTrip footer">
            <div className="site-footer__grid">
              <div className="site-footer__brand-block"><div className="site-footer__brand"><img className="site-footer__mark" src="./assets/bustrip-mark.svg" alt="" aria-hidden="true" /><div><strong>BusTrip</strong><span>Bus booking made simpler</span></div></div><p className="site-footer__intro">A booking and trip-management platform by Sukanya IT Support, helping passengers and bus teams stay connected throughout the journey.</p></div>
              <div><h2 className="site-footer__title">Information</h2><nav className="site-footer__links" aria-label="Legal links"><a href="#terms">Terms of Use</a><a href="#privacy">Privacy Policy</a><a href="#cancellation">Cancellation &amp; Refunds</a><a href="#contact">Grievance Contact</a></nav></div>
              <div><h2 className="site-footer__title">Help Desk</h2><div className="site-footer__contact"><a href="tel:+919691532315"><span aria-hidden="true">☎</span> +91 96915 32315</a><a href="mailto:ddz.jsn@gmail.com"><span aria-hidden="true">✉</span> ddz.jsn@gmail.com</a><div className="site-footer__address"><img src="./assets/india-flag.svg" alt="India" /><address>Below ICICI Bank, Beohari, Dist.- Shahdol, (M.P.) - 484771</address></div></div></div>
            </div>
            <div className="site-footer__bottom"><p className="site-footer__copyright">© 2026 <strong>Sukanya IT Support</strong>. All rights reserved.</p><p>Founded by Deepesh Tiwari · Beohari, Shahdol, Madhya Pradesh</p></div>
          </footer>
        </div>
  
)}
