import { useEffect, useState } from "react";
import "./portal.css";
let portalScriptsPromise: Promise<void> | undefined;
const scripts=["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",...Array.from({length:7},(_,i)=>import.meta.env.BASE_URL+"legacy/"+String(i).padStart(2,"0")+"-"+["table-tools","busy-indicator","portal-core","admin-management","customer-engine","table-sorting","android-back"][i]+".js")];
function loadPortalScripts(){if(!portalScriptsPromise)portalScriptsPromise=(async()=>{for(const src of scripts)await new Promise<void>((resolve,reject)=>{const e=document.createElement("script");e.src=src;e.async=false;e.onload=()=>resolve();e.onerror=()=>reject(new Error("Could not load "+src));document.head.appendChild(e)})})();return portalScriptsPromise}
export default function Portal(){const [err,setErr]=useState("");useEffect(()=>{let cancelled=false;loadPortalScripts().catch(e=>{if(!cancelled)setErr(e instanceof Error?e.message:"Portal scripts failed to load.")});return()=>{cancelled=true}},[]);return <>{err&&<div role="alert" className="portal-load-error">BusTrip could not load: {err}. Refresh the page or check your connection.</div>}<main id="portal-root">
      <div>
              <div id="appBusyBar" aria-hidden="true" />
              <div id="appBusyOverlay" role="status" aria-live="polite" aria-label="Processing">
                <div className="app-busy-card">
                  <div className="app-busy-spinner" aria-hidden="true" />
                  <div className="app-busy-title">Please wait…</div>
                  <div className="app-busy-subtitle">Your request is being processed</div>
                </div>
              </div>
              <dialog id="uploadedDocumentPreview" className="uploaded-document-preview" aria-labelledby="uploadedDocumentPreviewTitle">
                <div className="uploaded-document-preview-header">
                  <h2 id="uploadedDocumentPreviewTitle">Document preview</h2>
                  <button id="closeUploadedDocumentPreview" type="button" aria-label="Close document preview">×</button>
                </div>
                <img id="uploadedDocumentPreviewImage" alt="Uploaded document preview" />
              </dialog>
              <header className="site-header">
                <div className="site-header-inner">
                  <div className="site-brand">
                    <img className="site-brand-mark" src="./assets/bustrip-mark.svg" alt="" aria-hidden="true" />
                    <div className="site-brand-copy">
                      <h1>BusTrip</h1>
                      <p>Book your journey easily</p>
                    </div>
                  </div>
                  <nav aria-label="Main navigation">
                    <button id="bookTab" type="button">New Ticket</button>
                    <button id="customerTab" type="button">My Account</button>
                    <button id="adminTab" type="button">Admin Panel</button>
                  </nav>
                </div>
              </header>
              <main>
                <section id="searchPanel">
                  <div className="booking-hero-copy">
                    <span className="booking-hero-eyebrow">BUSTRIP</span>
                    <h2>Every journey starts with a plan.</h2>
                    <p>Find the right bus, pick your seats, and get ready to go.</p>
                    <div className="booking-route-illustration" aria-hidden="true">
                      <div className="booking-route-track" />
                      <span className="booking-route-stop booking-route-stop-start" />
                      <span className="booking-route-stop booking-route-stop-end" />
                      <span className="booking-route-bus">🚌</span>
                      <span className="booking-route-label booking-route-label-start">YOUR START</span>
                      <span className="booking-route-label booking-route-label-end">YOUR DESTINATION</span>
                    </div>
                    <div className="booking-hero-points">
                      <span><i>✓</i> Choose your route</span>
                      <span><i>✓</i> Pick your seat</span>
                    </div>
                  </div>
                  <div className="booking-search-card">
                    <div className="booking-search-heading">
                      <span className="booking-search-icon" aria-hidden="true">⌕</span>
                      <div>
                        <h2>Search Buses</h2>
                        <p>Enter your trip details to get started.</p>
                      </div>
                    </div>
                    <form id="searchForm">
                      <div className="booking-search-fields">
                        <div className="booking-field">
                          <label htmlFor="from">From</label>
                          <input id="from" defaultValue="Shahdol" list="stopSuggestions" autoComplete="off" required />
                        </div>
                        <div className="booking-field">
                          <label htmlFor="to">To</label>
                          <input id="to" defaultValue="Rewa" list="stopSuggestions" autoComplete="off" required />
                        </div>
                        <datalist id="stopSuggestions" />
                        <div className="booking-date-field">
                          <label>Journey Date</label>
                          <div className="journey-date-wrap">
                            <button id="dateDisplay" className="journey-date-trigger" type="button" aria-haspopup="dialog" aria-expanded="false">
                              <span><small id="journeyDateEyebrow">JOURNEY DATE · TODAY</small><strong id="journeyDateLabel" /></span>
                              <span className="journey-calendar-icon" aria-hidden="true">▦</span>
                            </button>
                            <div id="journeyDateSuggestions" className="journey-date-suggestions" aria-label="Suggested journey dates" />
                          </div>
                          <div id="journeyCalendarBackdrop" className="journey-calendar-backdrop" hidden>
                            <div id="journeyCalendar" className="journey-calendar" role="dialog" aria-modal="true" aria-label="Select journey date">
                              <div className="journey-calendar-head">
                                <button id="calendarPrev" type="button" aria-label="Previous month">
                                  ‹
                                </button>
                                <strong id="calendarMonthLabel" />
                                <button id="calendarNext" type="button" aria-label="Next month">
                                  ›
                                </button>
                              </div>
                              <div className="journey-calendar-grid" id="calendarWeekdays" />
                              <div className="journey-calendar-grid" id="calendarDays" />
                              <p className="journey-calendar-note">
                                Past dates are unavailable. Select today or a future date.
                              </p>
                            </div>
                          </div>
                        </div>
                        <input id="date" type="hidden" />
                      </div>
                      <button className="booking-search-submit" type="submit">Search Buses <span aria-hidden="true">→</span></button>
                    </form>
                  </div>
                </section>
                {/* Step 10A: Customer Login and Registration */}
                <section id="authPanel" hidden>
                  <div className="auth-visual auth-visual-customer" aria-hidden="true">
                    <div className="auth-visual-brand">BUSTRIP <span>BOOKING</span></div>
                    <div className="auth-visual-copy">
                      <span className="auth-visual-eyebrow">YOUR JOURNEY STARTS HERE</span>
                      <div className="auth-visual-title">Travel with ease.</div>
                      <p>Find your bus, choose your seat, and keep every trip in one place.</p>
                    </div>
                    <div className="auth-visual-art">
                      <div className="auth-route-line" />
                      <i className="auth-route-stop auth-route-stop-one" />
                      <i className="auth-route-stop auth-route-stop-two" />
                      <i className="auth-route-stop auth-route-stop-three" />
                      <span className="auth-route-city auth-route-city-one">YOUR CITY</span>
                      <span className="auth-route-city auth-route-city-two">NEXT STOP</span>
                      <span className="auth-moving-bus">🚌</span>
                      <div className="auth-float-card"><span>✦</span> Your next trip awaits</div>
                    </div>
                    <div className="auth-visual-footer"><span>Simple booking.</span> More time for the journey.</div>
                  </div>
                  <div className="auth-form-side">
                    <h2 id="authTitle">Customer Login</h2>
                    <p id="authMessage" role="status">
                      Login or create your customer account.
                    </p>
                    <form id="loginForm">
                      <label htmlFor="loginEmail">Email Address</label>
                      <input id="loginEmail" type="email" placeholder="Enter your registered email" required />
                      <label htmlFor="loginPassword">Password</label>
                      <input id="loginPassword" type="password" minLength={6} placeholder="Enter password" required />
                      <button type="submit">Login</button>
                    </form>
                    <form id="registerForm" hidden>
                      <label htmlFor="regName">Full Name</label>
                      <input id="regName" maxLength={80} placeholder="Enter your name" required />
                      <label htmlFor="regMobile">Mobile Number</label>
                      <input id="regMobile" type="text" inputMode="numeric" autoComplete="tel-national" maxLength={10} minLength={10} pattern="[6-9][0-9]{9}" placeholder="10-digit mobile number" required />
                      <label htmlFor="regEmail">Email Address</label>
                      <input id="regEmail" type="email" placeholder="Enter your email" required />
                      <label htmlFor="regPassword">Create Password</label>
                      <input id="regPassword" type="password" minLength={6} placeholder="Minimum 6 characters" required />
                      <label htmlFor="regConfirmPassword">Confirm Password</label>
                      <input id="regConfirmPassword" type="password" minLength={6} placeholder="Re-enter password" required />
                      <button type="submit">Create Customer Account</button>
                    </form>
                    <p id="authSwitchText">New customer?</p>
                    <button type="button" id="authSwitchBtn">Create Account</button>
                    <button type="button" id="logoutBtn" hidden>Logout</button>
                    <button type="button" id="authNewTicketBtn">New Ticket</button>
                  </div>
                </section>
                <section id="dashboardPanel" hidden>
                  <div className="customer-header-actions">
                    <button id="dashboardLogoutBtn" type="button" aria-label="Logout" title="Logout">
                      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M10.09 15.59 11.5 17l5-5-5-5-1.41 1.41L12.67 11H3v2h9.67zM19 3H5c-1.1 0-2 .9-2 2v4h2V5h14v14H5v-4H3v4c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z" /></svg>
                    </button>
                  </div>
                  <h2>Customer Dashboard</h2>
                  <p>
                    View your bookings, ticket status and journey details across devices.
                  </p>
                  <div id="bookingStats" className="summary" />
                  <div id="myBookingsList" />
                  <button id="dashboardSearchBtn" type="button">New Ticket</button>
                </section>
                <section id="results" hidden>
                  <button id="resultsBackBtn" className="booking-step-back" type="button" aria-label="Back to search" title="Back to search">←</button>
                  <h2>Available Buses</h2>
                  <div id="busList" />
                </section>
                <section id="seatPanel" hidden>
                  <button id="seatBackBtn" className="booking-step-back" type="button" aria-label="Back to buses" title="Back to buses">←</button>
                  <h2>Select Seats</h2>
                  <p id="busInfo" />
                  <div className="seat-legend">
                    <span><i className="legend-seat available" /> Available</span>
                    <span><i className="legend-seat chosen" /> Selected</span>
                    <span><i className="legend-seat booked" /> Booked</span>
                  </div>
                  <div id="seatList" className="seats" />
                  <p id="total" className="summary">Seats: 0 | Total ₹0</p>
                  <button id="continueBtn">Continue</button>
                </section>
                <section id="passengerPanel" hidden>
                  <button id="passengerBackBtn" className="booking-step-back" type="button" aria-label="Back to seat selection" title="Back to seat selection">←</button>
                  <h2>Passenger Details</h2>
                  <p className="passenger-panel-intro">Enter each passenger’s name, age and gender. Your account contact details are used for the booking.</p>
                  <form id="passengerForm">
                    <div id="passengers" />
                    <button type="submit">Continue to Trip Details</button>
                  </form>
                </section>
                <section id="reviewPanel" hidden>
                  <button id="reviewBackBtn" className="booking-step-back" type="button" aria-label="Back to passenger details" title="Back to passenger details">←</button>
                  <h2>Review &amp; Pay</h2>
                  <p className="review-payment-note">Check your journey, seats and passenger details before paying. Your ticket is confirmed only after the payment provider verifies the payment.</p>
                  <div id="reviewRouteSummary" />
                  <div id="reviewDetails" />
                  <form id="reviewForm">
                    <div className="review-payment-card">
                      <div className="review-payment-heading"><span>PAYMENT</span><strong id="selectedPaymentLabel">Cashfree · UPI and supported methods</strong></div>
                      <div id="bookingPaymentOptions" className="booking-payment-options" role="radiogroup" aria-label="Choose payment provider">
                        <label className="booking-payment-option"><input type="radio" name="bookingPaymentGateway" defaultValue="cashfree" defaultChecked /><span>Cashfree · UPI and supported methods</span></label>
                        <label className="booking-payment-option"><input type="radio" name="bookingPaymentGateway" defaultValue="razorpay" /><span>Razorpay · UPI, cards and supported methods</span></label>
                      </div>
                      <p id="paymentStatus" className="review-payment-note" data-state="ready" role="status" aria-live="polite">Your seat fare is shown above. Continue to secure checkout.</p>
                      <button id="confirmBookingBtn" type="submit">Continue to secure payment</button>
                    </div>
                  </form>
                </section>
                <div id="ticketBackdrop" />
                <section id="ticketPanel" hidden>
                  <h2>Booking Ticket</h2>
                  <div id="ticket" />
                  <button id="ticketBackBtn" type="button">← Back</button>
                  <button id="ticketPrintBtn" type="button">Print</button>
                  <button id="newSearch">New Ticket</button>
                </section>
                <section id="pnrPanel">
                  <div className="pnr-panel-heading">
                    <span className="pnr-heading-icon" aria-hidden="true">⌕</span>
                    <div>
                      <h2>Find Booking / PNR</h2>
                      <p>Enter your booking reference to view your journey details.</p>
                    </div>
                  </div>
                  <form id="pnrForm">
                    <label htmlFor="lookupPnr">Booking PNR</label>
                    <div className="pnr-input-wrap">
                      <span className="pnr-input-icon" aria-hidden="true">⌕</span>
                      <input id="lookupPnr" required placeholder="Enter your booking PNR" autoComplete="off" spellCheck="false" />
                    </div>
                    <button type="submit">Find Booking</button>
                  </form>
                  <div id="pnrResult" />
                </section>
                {/* Admin Login Panel */}
                <section id="adminLoginPanel" hidden>
                  <div className="auth-visual auth-visual-admin" aria-hidden="true">
                    <div className="auth-visual-brand">BUSTRIP <span>BOOKING</span></div>
                    <div className="auth-visual-copy">
                      <span className="auth-visual-eyebrow">OPERATIONS DASHBOARD</span>
                      <div className="auth-visual-title">Everything in motion.</div>
                      <p>Manage routes, trips, bookings, and payments from one clear workspace.</p>
                    </div>
                    <div className="auth-visual-art">
                      <div className="auth-route-line" />
                      <i className="auth-route-stop auth-route-stop-one" />
                      <i className="auth-route-stop auth-route-stop-two" />
                      <i className="auth-route-stop auth-route-stop-three" />
                      <span className="auth-route-city auth-route-city-one">OPERATIONS</span>
                      <span className="auth-route-city auth-route-city-two">ON TRACK</span>
                      <span className="auth-moving-bus">🚌</span>
                      <div className="auth-float-card"><span>✓</span> All trips in view</div>
                    </div>
                    <div className="auth-visual-footer"><span>Clear oversight.</span> Smoother journeys.</div>
                  </div>
                  <div className="auth-form-side">
                    <h2>Admin Login</h2>
                    <p id="adminLoginMessage" role="status">Enter Admin credentials...</p>
                    <form id="adminLoginForm">
                      <label htmlFor="adminUsername">Admin Email</label>
                      <input id="adminUsername" type="email" required autoComplete="username" placeholder="Admin email" />
                      <label htmlFor="adminPassword">Password</label>
                      <input id="adminPassword" type="password" required autoComplete="current-password" />
                      <button type="submit">Login as Admin</button>
                    </form>
                    <button type="button" id="adminLoginBackBtn">New Ticket</button>
                  </div>
                </section>
                <section id="adminPanel" hidden>
                  <div className="admin-panel-header-card">
                    <div className="admin-header-actions" />
                    <div className="admin-panel-heading-content">
                      <span className="admin-overview-eyebrow">BUSTRIP</span>
                      <h2>Admin Panel &amp; Dashboard</h2>
                      <p>Operators, Buses, Routes, Stoppages, Trips &amp; Fares Management.</p>
                      <div id="currentAdminMessage" role="status" aria-live="polite" />
                    </div>
                  </div>
                  <div className="admin-layout">
                    <aside className="admin-sidebar">
                      <div className="admin-sidebar-title">
                        <div>BUSTRIP
                          <small style={{display: 'block', fontSize: 11, fontWeight: 400, marginTop: 5}}>ADMIN PANEL</small>
                        </div>
                        <button className="admin-menu-toggle" type="button" aria-label="Hide navigation menu" aria-expanded="true" aria-controls="adminNavMenu">
                          <span /><span /><span />
                        </button>
                      </div>
                      <div className="admin-nav-menu" id="adminNavMenu">
                        <details className="admin-nav-group" open>
                          <summary>Dashboard</summary>
                          <div className="admin-nav-group-items">
                            <button type="button" className="admin-nav-btn active" data-admin-target="overview">🏠 Overview</button>
                            <button type="button" className="admin-nav-btn" data-admin-target="operator-requests">📝 Route &amp; fare requests</button>
                          </div>
                        </details>
                        <details className="admin-nav-group">
                          <summary>Route setup</summary>
                          <div className="admin-nav-group-items">
                            <button type="button" className="admin-nav-btn" data-admin-target="routes">🛣️ Routes</button>
                            <button type="button" className="admin-nav-btn" data-admin-target="stops">📍 Stops</button>
                            <button type="button" className="admin-nav-btn" data-admin-target="route-fares">💰 Fares</button>
                          </div>
                        </details>
                        <details className="admin-nav-group">
                          <summary>Fleet management</summary>
                          <div className="admin-nav-group-items">
                            <button type="button" className="admin-nav-btn" data-admin-target="operators">👥 Operator</button>
                            <button type="button" className="admin-nav-btn" data-admin-target="conductors">🧑‍✈️ Conductor</button>
                            <button type="button" className="admin-nav-btn" data-admin-target="buses">🚌 Buses</button>
                          </div>
                        </details>
                        <details className="admin-nav-group">
                          <summary>Trips &amp; bookings</summary>
                          <div className="admin-nav-group-items">
                            <button type="button" className="admin-nav-btn" data-admin-target="trips">📅 Trips</button>
                            <button type="button" className="admin-nav-btn" data-admin-target="bookings">🎫 All Bookings</button>
                          </div>
                        </details>
                        <details className="admin-nav-group">
                          <summary>Customer Management</summary>
                          <div className="admin-nav-group-items">
                            <button type="button" className="admin-nav-btn" data-admin-target="customers">👥 Customers</button>
                            <button type="button" className="admin-nav-btn" data-admin-target="customer-batua">🎁 Batua</button>
                          </div>
                        </details>
                        <details className="admin-nav-group">
                          <summary>Payments</summary>
                          <div className="admin-nav-group-items">
                            <button type="button" className="admin-nav-btn" data-admin-target="payments-settlements">💳 Payments &amp; Settlements</button>
                          </div>
                        </details>
                        <details className="admin-nav-group">
                          <summary>Reports &amp; tools</summary>
                          <div className="admin-nav-group-items">
                            <button type="button" className="admin-nav-btn" data-admin-target="reports">📊 Reports</button>
                            <button type="button" className="admin-nav-btn" data-admin-target="notifications">🔔 Notifications</button>
                            <button type="button" className="admin-nav-btn" data-admin-target="home-promo">🎨 Promos &amp; Offers</button>
                            <button type="button" className="admin-nav-btn" data-admin-target="booking-delete">🗑️ Booking Delete</button>
                            <button type="button" className="admin-nav-btn" data-admin-target="backup">💾 Backup</button>
                          </div>
                        </details>
                      </div>
                    </aside>
                    <div className="admin-content">
                      <div className="admin-topbar">
                        <button type="button" id="adminNotificationBell" className="admin-notification-bell" aria-label="Open notifications" title="Notifications">
                          🔔
                          <span id="adminNotificationBadge" hidden>0</span>
                        </button>
                      </div>
                      <div className="admin-section-view admin-overview active" data-admin-view="overview">
                        <div className="admin-overview-heading">
                          <div>
                            <span className="admin-overview-eyebrow">BUS TRIP OPERATIONS</span>
                            <h3>Dashboard overview</h3>
                            <p>A quick view of your fleet, bookings and today's revenue.</p>
                          </div>
                          <span className="admin-overview-live"><i /> Admin workspace</span>
                        </div>
                        <div className="admin-stats-grid">
                          <div className="admin-stat-card">
                            <div className="admin-stat-label"><span aria-hidden="true">OP</span><span>Total operators</span></div>
                            <strong id="overviewOperators">0</strong>
                          </div>
                          <div className="admin-stat-card">
                            <div className="admin-stat-label"><span aria-hidden="true">BU</span><span>Total buses</span></div>
                            <strong id="overviewBuses">0</strong>
                          </div>
                          <div className="admin-stat-card">
                            <div className="admin-stat-label"><span aria-hidden="true">RT</span><span>Total routes</span></div>
                            <strong id="overviewRoutes">0</strong>
                          </div>
                          <div className="admin-stat-card">
                            <div className="admin-stat-label"><span aria-hidden="true">TR</span><span>Total trips</span></div>
                            <strong id="overviewTrips">0</strong>
                          </div>
                          <div className="admin-stat-card">
                            <div className="admin-stat-label"><span aria-hidden="true">BK</span><span>Total bookings</span></div>
                            <strong id="overviewBookings">0</strong>
                          </div>
                          <div className="admin-stat-card">
                            <div className="admin-stat-label"><span aria-hidden="true">TD</span><span>Today's bookings</span></div>
                            <strong id="overviewTodayBookings">0</strong>
                          </div>
                          <div className="admin-stat-card">
                            <div className="admin-stat-label"><span aria-hidden="true">₹</span><span>Today's revenue</span></div>
                            <strong id="overviewTodayRevenue">₹0</strong>
                          </div>
                        </div>
                        <div id="adminOverviewPnrCard" className="admin-overview-pnr">
                          <div className="admin-overview-pnr-head">
                            <span className="admin-overview-pnr-icon" aria-hidden="true">⌕</span>
                            <div>
                              <h3>Find booking or ticket</h3>
                              <p>Enter a PNR to view the complete booking details.</p>
                            </div>
                          </div>
                          <form id="adminOverviewPnrForm" className="admin-overview-pnr-form">
                            <input id="adminOverviewPnr" type="text" required autoComplete="off" placeholder="Enter booking PNR" aria-label="Booking PNR" />
                            <button type="submit" id="adminOverviewPnrBtn" className="row-action is-view">Search PNR</button>
                          </form>
                          <div id="adminOverviewPnrResult" className="admin-overview-pnr-result" aria-live="polite" />
                        </div>
                        <div className="admin-recent-bookings admin-overview-recent">
                          <h3>Recent Bookings</h3>
                          <p>Latest customer bookings</p>
                          <div id="overviewRecentBookings">
                            Loading bookings...
                          </div>
                        </div>
                        <div className="admin-quick-actions admin-overview-actions">
                          <h3>Quick Actions</h3>
                          <p>Shortcuts for common tasks</p>
                          <div className="quick-actions-grid">
                            <button type="button" className="quick-action-btn" data-admin-target="buses">
                              🚌 Add New Bus
                            </button>
                            <button type="button" className="quick-action-btn" data-admin-target="routes">
                              🛣️ Add New Route
                            </button>
                            <button type="button" className="quick-action-btn" data-admin-target="trips">
                              📅 Create New Trip
                            </button>
                            <button type="button" className="quick-action-btn" data-admin-target="bookings">
                              🎫 View All Bookings
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="admin-section-view" data-admin-view="operators">
                        <section id="operatorOnboardingLanding">
                          <div className="operator-onboarding-heading">
                            <div>
                              <h3>Operator onboarding</h3>
                              <p>Collect the operator’s legal and service profile, owner contacts, KYC, settlement bank details and supporting documents. New profiles stay inactive until KYC is verified and sign-in access is ready.</p>
                            </div>
                            <span className="operator-onboarding-tag">ADMIN WORKFLOW</span>
                          </div>
                          <div className="operator-onboarding-actions" style={{justifyContent: 'flex-start', margin: '0 0 18px', padding: 0, border: 0}}><button id="operatorOnboardingRegister" type="button" className="row-action is-positive admin-form-trigger">＋ Register Operator</button></div>
                          <h4>Operator records</h4>
                          <p className="operator-onboarding-intro">Review the saved documents and mark KYC verified before activation. Sign-in credentials must be provisioned separately.</p>
                          <div id="currentOperators" />
                        </section>
                        <div id="operatorOnboardingFormScreen" hidden>
                          <button type="button" id="operatorOnboardingFormBack" className="row-action" style={{margin: '0 0 16px'}}>← Back to operators</button>
                          <div className="operator-onboarding-heading"><div><h3>Register Operator</h3><p>Complete each step, then review before saving the operator as inactive.</p></div><span className="operator-onboarding-tag">5-STEP FORM</span></div>
                          <section className="operator-onboarding-card" aria-labelledby="operatorOnboardingTitle">
                            <h4 id="operatorOnboardingTitle">Start operator onboarding</h4>
                            <p className="operator-onboarding-intro">Keep the company, owner, service and settlement details handy. You can review everything before saving the inactive profile.</p>
                            <form id="currentOperatorForm" className="operator-onboarding-form" noValidate>
                              <ol className="operator-onboarding-steps" aria-label="Operator onboarding steps">
                                <li data-onboarding-indicator={1} aria-current="step"><span>1</span> Business &amp; service</li>
                                <li data-onboarding-indicator={2}><span>2</span> Owner &amp; contacts</li>
                                <li data-onboarding-indicator={3}><span>3</span> KYC &amp; bank</li>
                                <li data-onboarding-indicator={4}><span>4</span> KYC &amp; documents</li>
                                <li data-onboarding-indicator={5}><span>5</span> Review</li>
                              </ol>
                              <p className="operator-onboarding-help operator-live-check-note">Live checks flag format, consistency and duplicate sign-in details while you enter them. PAN identity, document contents and bank ownership still require KYC/Cashfree verification.</p>
                              <div data-onboarding-step={1}>
                                <h4>Operator, company &amp; bus service</h4>
                                <p className="operator-onboarding-intro">Record the registered business identity and how its bus services operate.</p>
                                <div className="operator-onboarding-grid">
                                  <div><label htmlFor="currentOperatorName">Operator/display name *</label><input id="currentOperatorName" name="operator_name" data-onboarding-field type="text" autoComplete="organization" maxLength={120} required /></div>
                                  <div><label htmlFor="operatorLegalName">Registered legal name *</label><input id="operatorLegalName" data-onboarding-field name="legal_name" type="text" maxLength={160} required /></div>
                                  <div><label htmlFor="currentOperatorPhone">Business contact phone *</label><input id="currentOperatorPhone" name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} required /></div>
                                  <div><label htmlFor="currentOperatorEmail">Operator sign-in email *</label><input id="currentOperatorEmail" name="email" type="email" autoComplete="email" maxLength={254} required /></div>
                                  <div><label htmlFor="operatorServiceModel">Service model *</label><select id="operatorServiceModel" data-onboarding-field name="service_model" required><option value="">Select service model</option><option>Scheduled routes</option><option>Charter / contract</option><option>Scheduled and charter</option></select></div>
                                  <div><label htmlFor="operatorBusTypes">Bus types and services *</label><input id="operatorBusTypes" data-onboarding-field name="bus_service_types" maxLength={240} required placeholder="AC seater, non-AC sleeper, Volvo, etc." /></div>
                                  <div className="operator-onboarding-field--wide operator-state-picker">
                                    <p className="operator-state-picker__title">Operating states &amp; Union Territories *</p>
                                    <div className="operator-state-picker__actions"><button type="button" id="operatorStatesSelectAll">Select all</button><button type="button" id="operatorStatesClearAll">Clear all</button><span>Choose service areas. Saved as short codes such as MP, UP and DL.</span></div>
                                    <div id="operatorServiceRegions" className="operator-state-options" role="group" aria-label="Operating states and Union Territories" />
                                  </div>
                                </div>
                                <p className="operator-onboarding-help">The sign-in email must match the Supabase Auth account that will access BusTrip Operator.</p>
                              </div>
                              <div data-onboarding-step={2} hidden>
                                <h4>Owner &amp; operating contact</h4>
                                <div className="operator-onboarding-grid">
                                  <div><label htmlFor="operatorOwnerName">Owner / authorised person full name *</label><input id="operatorOwnerName" data-onboarding-field name="owner_name" autoComplete="name" maxLength={120} required /></div>
                                  <div><label htmlFor="operatorOwnerPhone">Owner mobile *</label><input id="operatorOwnerPhone" data-onboarding-field name="owner_phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} required /></div>
                                  <div><label htmlFor="operatorOwnerEmail">Owner email *</label><input id="operatorOwnerEmail" data-onboarding-field name="owner_email" type="email" autoComplete="email" maxLength={254} required /></div>
                                  <div><label htmlFor="operatorOpsContactName">Day-to-day operating contact <span className="operator-field-optional">Optional</span></label><input id="operatorOpsContactName" data-onboarding-field name="operations_contact_name" maxLength={120} /></div>
                                  <div><label htmlFor="operatorOpsContactPhone">Operations contact phone <span className="operator-field-optional">Optional</span></label><input id="operatorOpsContactPhone" data-onboarding-field name="operations_contact_phone" type="tel" inputMode="tel" maxLength={30} /></div>
                                  <div><label htmlFor="operatorOpsContactEmail">Operations contact email <span className="operator-field-optional">Optional</span></label><input id="operatorOpsContactEmail" data-onboarding-field name="operations_contact_email" type="email" maxLength={254} /></div>
                                </div>
                              </div>
                              <div data-onboarding-step={3} hidden>
                                <h4>Tax identity, KYC &amp; bank settlement</h4>
                                <p className="operator-onboarding-intro">Bank details are used for operator settlement. Verify the account holder and IFSC before activation.</p>
                                <div className="operator-onboarding-grid">
                                  <div><label htmlFor="operatorBusinessPan">Business PAN *</label><input id="operatorBusinessPan" data-onboarding-field name="business_pan" maxLength={10} required placeholder="ABCDE1234F" /></div>
                                  <div><label htmlFor="operatorAccountHolder">Bank account holder name *</label><input id="operatorAccountHolder" data-onboarding-field name="account_holder" maxLength={120} required /></div>
                                  <div><label htmlFor="operatorAccountNumber">Bank account number *</label><input id="operatorAccountNumber" data-onboarding-field name="account_number" type="password" inputMode="numeric" autoComplete="off" maxLength={34} required /></div>
                                  <div><label htmlFor="operatorAccountNumberConfirm">Confirm account number *</label><input id="operatorAccountNumberConfirm" name="account_number_confirm" type="password" inputMode="numeric" autoComplete="off" maxLength={34} required /></div>
                                  <div><label htmlFor="operatorIfsc">IFSC *</label><input id="operatorIfsc" data-onboarding-field name="ifsc" autoCapitalize="characters" maxLength={11} required placeholder="SBIN0001234" /></div>
                                </div>
                                <p className="operator-onboarding-help">Collect only the bank details needed for settlements. Never request card PIN, CVV, OTP, UPI PIN or net-banking password.</p>
                              </div>
                              <div data-onboarding-step={4} hidden>
                                <h4>Additional KYC details &amp; documents</h4>
                                <p className="operator-onboarding-intro">Add applicable business identity details. Registration, GST and authorised-person evidence are optional unless the detail applies to this operator. Documents are stored privately; PDF, JPG, PNG or WEBP up to 8 MB each.</p>
                                <div className="operator-onboarding-grid">
                                  <div><label htmlFor="operatorBusinessType">Business constitution *</label><select id="operatorBusinessType" data-onboarding-field name="business_type" required><option value="">Select constitution</option><option>Proprietorship</option><option>Partnership</option><option>Limited Liability Partnership</option><option>Private Limited Company</option><option>Public Limited Company</option><option>Other</option></select></div>
                                  <div><label htmlFor="operatorRegistrationId">CIN / LLPIN / registration number <span className="operator-field-optional">Optional</span></label><input id="operatorRegistrationId" data-onboarding-field name="registration_id" maxLength={40} /></div>
                                  <div><label htmlFor="operatorGstin">GSTIN <span className="operator-field-optional">Optional</span></label><input id="operatorGstin" data-onboarding-field name="gstin" maxLength={15} placeholder="15-character GSTIN" /></div>
                                  <div><label htmlFor="operatorOwnerPan">Owner / authorised person PAN <span className="operator-field-optional">Optional</span></label><input id="operatorOwnerPan" data-onboarding-field name="owner_pan" maxLength={10} placeholder="ABCDE1234F" /></div>
                                  <div><label htmlFor="operatorFleetSize">Bus fleet size <span className="operator-field-optional">Optional</span></label><input id="operatorFleetSize" data-onboarding-field name="fleet_size" type="number" min={1} max={10000} inputMode="numeric" /></div>
                                  <div className="operator-onboarding-field--wide"><label htmlFor="operatorBusinessAddress">Registered business address <span className="operator-field-optional">Optional</span></label><textarea id="operatorBusinessAddress" data-onboarding-field name="registered_address" autoComplete="street-address" maxLength={500} defaultValue={""} /></div>
                                </div>
                                <h5 className="operator-onboarding-section-title">Supporting documents (upload when applicable)</h5>
                                <div className="operator-onboarding-file"><label htmlFor="operatorDocBusinessPan">Business PAN card *</label><label className="admin-bus-upload-control"><span className="admin-bus-upload-state is-empty" data-operator-upload-state="business_pan" aria-hidden="true">＋</span><span data-operator-upload-label="business_pan">Select to upload</span><input id="operatorDocBusinessPan" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" data-operator-document="business_pan" /></label><small>Upload a clear image or PDF; mask unrelated personal details where possible.</small></div>
                                <div className="operator-onboarding-file"><label htmlFor="operatorDocBankProof">Cancelled cheque or bank proof *</label><label className="admin-bus-upload-control"><span className="admin-bus-upload-state is-empty" data-operator-upload-state="bank_proof" aria-hidden="true">＋</span><span data-operator-upload-label="bank_proof">Select to upload</span><input id="operatorDocBankProof" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" data-operator-document="bank_proof" /></label><small>Account holder and IFSC should be legible. Do not upload ATM card details.</small></div>
                                <div className="operator-onboarding-file"><label htmlFor="operatorDocOwnerPan">Owner / authorised person PAN <span className="operator-field-optional">Optional</span></label><label className="admin-bus-upload-control"><span className="admin-bus-upload-state is-empty" data-operator-upload-state="owner_pan" aria-hidden="true">＋</span><span data-operator-upload-label="owner_pan">Select to upload</span><input id="operatorDocOwnerPan" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" data-operator-document="owner_pan" /></label><small>Upload when an authorised-person PAN is supplied or required for the business constitution.</small></div>
                                <div className="operator-onboarding-file"><label htmlFor="operatorDocRegistration">Business registration certificate <span className="operator-field-optional">Optional</span></label><label className="admin-bus-upload-control"><span className="admin-bus-upload-state is-empty" data-operator-upload-state="registration" aria-hidden="true">＋</span><span data-operator-upload-label="registration">Select to upload</span><input id="operatorDocRegistration" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" data-operator-document="registration" /></label><small>Upload if a registration number is provided.</small></div>
                                <div className="operator-onboarding-file"><label htmlFor="operatorDocGst">GST registration certificate <span className="operator-field-optional">Optional</span></label><label className="admin-bus-upload-control"><span className="admin-bus-upload-state is-empty" data-operator-upload-state="gst_certificate" aria-hidden="true">＋</span><span data-operator-upload-label="gst_certificate">Select to upload</span><input id="operatorDocGst" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" data-operator-document="gst_certificate" /></label><small>Upload if a GSTIN is provided.</small></div>
                              </div>
                              <div data-onboarding-step={5} hidden>
                                <h4>Review &amp; save pending operator</h4>
                                <p className="operator-onboarding-intro">Check the profile, bank settlement information and uploaded evidence before saving.</p>
                                <dl id="operatorOnboardingReview" className="operator-onboarding-review" />
                                <section className="document-review-section">
                                  <h5>Uploaded documents</h5>
                                  <div id="operatorOnboardingReviewDocuments" className="document-preview-gallery" />
                                </section>
                                <div className="operator-onboarding-notice"><strong>Before activation:</strong> verify identity, legal and bank details, then create the matching sign-in account. This form saves the operator as inactive and does not create login credentials.</div>
                                <label className="operator-onboarding-confirm"><input id="operatorOnboardingConfirm" type="checkbox" required /> I confirm the information was provided for operator onboarding and will be verified before activation.</label>
                              </div>
                              <div className="operator-onboarding-actions">
                                <button id="operatorOnboardingBack" type="button" hidden>Back</button>
                                <span className="operator-onboarding-spacer" />
                                <button id="operatorOnboardingNext" type="button">Continue</button>
                                <button id="operatorOnboardingSubmit" type="submit" hidden>Save pending operator</button>
                              </div>
                            </form>
                          </section>
                        </div>
                        <div id="operatorOnboardingDetailsScreen" hidden>
                          <button type="button" id="operatorOnboardingDetailsBack" className="row-action" style={{margin: '0 0 16px'}}>← Back to operators</button>
                          <div className="operator-onboarding-heading"><div><h3 id="operatorDetailsScreenTitle">Operator onboarding details</h3><p>Review business, owner, bank and KYC documents. Changes here return you to the operator records.</p></div><span className="operator-onboarding-tag">PRIVATE DETAILS</span></div>
                          <div id="operatorOnboardingDetailsContent" />
                        </div>
                      </div>
                      <div className="admin-section-view" data-admin-view="buses">
                        <section id="busOnboardingLanding">
                          <div className="operator-onboarding-heading">
                            <div>
                              <h3>Buses</h3>
                              <p>Review operator-submitted bus requests, inspect vehicle documents and manage approved fleet records.</p>
                            </div>
                            <span className="operator-onboarding-tag">FLEET MANAGEMENT</span>
                          </div>
                          <div className="operator-onboarding-actions" style={{justifyContent: 'flex-start', margin: '0 0 18px', padding: 0, border: 0}}><button id="openCurrentBusForm" type="button" className="row-action is-positive admin-form-trigger">＋ Add Bus</button></div>
                          <h4>Bus records</h4>
                          <p className="operator-onboarding-intro">Requests awaiting review appear first. Open a record to inspect details, request corrections or approve the bus.</p>
                          <div id="currentBuses" />
                        </section>
                        <div id="busOnboardingFormScreen" hidden>
                          <button type="button" id="busOnboardingFormBack" className="row-action" style={{margin: '0 0 16px'}}>← Back to buses</button>
                          <div className="operator-onboarding-heading"><div><h3 id="busFormScreenTitle">Register Bus</h3><p>Enter the bus identity, seating setup and available supporting documents.</p></div><span className="operator-onboarding-tag">FLEET DETAILS</span></div>
                          <section className="operator-onboarding-card" aria-labelledby="busFormTitle">
                            <form id="currentBusForm" className="admin-bus-form operator-onboarding-form">
                              <div className="admin-bus-form-heading">
                                <span>FLEET DETAILS</span>
                                <h4 id="busFormTitle">Register a bus</h4>
                                <p>Complete the bus details, seating setup and available documents.</p>
                              </div>
                              <ol className="operator-onboarding-steps admin-bus-steps" aria-label="Bus form steps">
                                <li data-bus-step-indicator={1} aria-current="step"><span>1</span> Bus details</li>
                                <li data-bus-step-indicator={2}><span>2</span> Seating</li>
                                <li data-bus-step-indicator={3}><span>3</span> Documents</li>
                              </ol>
                              <section data-bus-step={1}>
                                <h4>Bus details</h4>
                                <p>Choose the operator and enter the bus identity.</p>
                                <div className="admin-bus-fields">
                                  <label htmlFor="currentBusOperator">Operator <em>Required</em>
                                    <select id="currentBusOperator" required />
                                  </label>
                                  <label htmlFor="currentBusName">Bus name <em>Required</em>
                                    <input id="currentBusName" required maxLength={100} placeholder="e.g. City Express" autoComplete="organization-title" />
                                  </label>
                                  <label htmlFor="currentBusRegisteredOwner">Registered owner name <em>Optional</em>
                                    <input id="currentBusRegisteredOwner" maxLength={120} placeholder="As printed on the RC" autoComplete="name" />
                                  </label>
                                  <label htmlFor="currentBusNumber">Registration number (RC) <em>Required</em>
                                    <input id="currentBusNumber" required maxLength={20} placeholder="e.g. MP18TB0001" autoComplete="off" />
                                  </label>
                                  <label htmlFor="currentBusManufacturer">Manufacturer <em>Optional</em>
                                    <input id="currentBusManufacturer" maxLength={100} placeholder="Vehicle manufacturer" />
                                  </label>
                                  <label htmlFor="currentBusModel">Model <em>Optional</em>
                                    <input id="currentBusModel" maxLength={100} placeholder="Vehicle model" />
                                  </label>
                                  <label htmlFor="currentBusManufactureYear">Manufacturing year <em>Optional</em>
                                    <input id="currentBusManufactureYear" type="number" min={1950} max={2100} inputMode="numeric" placeholder="YYYY" />
                                  </label>
                                </div>
                              </section>
                              <section data-bus-step={2} hidden>
                                <h4>Bus type &amp; seating</h4>
                                <p>Choose AC, deck configuration, seat type and placement. Total capacity updates automatically.</p>
                                <div className="admin-bus-seating">
                                  <div className="admin-bus-seating-heading">
                                    <h5>Seating configuration</h5>
                                    <p>Set chair or sleeper layout and capacity for each deck.</p>
                                  </div>
                                  <div className="admin-bus-fields admin-bus-seat-fields">
                                    <label htmlFor="currentBusAcType">Air conditioning <em>Required</em>
                                      <select id="currentBusAcType"><option>AC</option><option>Non AC</option></select>
                                    </label>
                                    <label htmlFor="currentBusLayout">Seat layout <em>Required</em>
                                      <select id="currentBusLayout"><option>Single decker</option><option>Double decker</option></select>
                                    </label>
                                    <div id="currentBusSingleDeckPanel" className="admin-bus-fields admin-bus-deck-panel">
                                      <label htmlFor="currentBusSingleSeatType">Seat type <em>Required</em>
                                        <select id="currentBusSingleSeatType"><option>Chair seats</option><option>Sleeper berths</option></select>
                                      </label>
                                      <label htmlFor="currentBusSingleLayout">Seat placement / layout <em>Required</em>
                                        <select id="currentBusSingleLayout"><option>2x2</option><option>2x3</option><option>3x3</option></select>
                                      </label>
                                      <label htmlFor="currentBusSingleCount">Seats or berths <em>Required</em>
                                        <input id="currentBusSingleCount" type="number" min={1} max={100} defaultValue={40} inputMode="numeric" />
                                      </label>
                                    </div>
                                    <div id="currentBusDeckLayouts" className="admin-bus-deck-layouts" hidden>
                                      <label htmlFor="currentBusLowerSeatType">Lower deck seat type <em>Required</em>
                                        <select id="currentBusLowerSeatType"><option>Chair seats</option><option>Sleeper berths</option></select>
                                      </label>
                                      <label htmlFor="currentBusLowerLayout">Lower deck layout <em>Required</em>
                                        <select id="currentBusLowerLayout"><option>2x2</option><option>2x3</option><option>3x3</option></select>
                                      </label>
                                      <label htmlFor="currentBusLowerSeats">Lower deck seats / berths <em>Required</em>
                                        <input id="currentBusLowerSeats" type="number" min={1} max={100} defaultValue={20} inputMode="numeric" />
                                      </label>
                                      <label htmlFor="currentBusUpperSeatType">Upper deck seat type <em>Required</em>
                                        <select id="currentBusUpperSeatType"><option>Chair seats</option><option>Sleeper berths</option></select>
                                      </label>
                                      <label id="currentBusUpperLayoutLabel" htmlFor="currentBusUpperLayout">Upper deck layout <em>Required</em>
                                        <select id="currentBusUpperLayout"><option>2x2</option><option>2x3</option><option>3x3</option></select>
                                      </label>
                                      <label htmlFor="currentBusUpperBerths">Upper deck berths <em>Required for double deck</em>
                                        <input id="currentBusUpperBerths" type="number" min={1} max={100} defaultValue={20} inputMode="numeric" />
                                      </label>
                                    </div>
                                    <label htmlFor="currentBusSeats">Total seats / berths · automatic <em>Auto</em>
                                      <input id="currentBusSeats" type="number" min={1} max={100} defaultValue={40} readOnly />
                                    </label>
                                  </div>
                                  <p id="currentBusSeatSummary" className="admin-bus-seat-summary" aria-live="polite" />
                                </div>
                                <input id="currentBusType" type="hidden" defaultValue="Non AC Seater" />
                              </section>
                              <section data-bus-step={3} hidden>
                                <h4>Vehicle documents</h4>
                                <p>These uploads are optional. Add the document number, validity and file if available.</p>
                                <div className="admin-bus-seating admin-bus-documents">
                                  <div className="admin-bus-seating-heading">
                                    <h5>Supporting vehicle documents · optional</h5>
                                    <p>Upload any available certificates in PDF, JPG, PNG or WEBP format. Each file can be up to 8 MB.</p>
                                  </div>
                                  <div className="admin-bus-document-grid">
                                    <div className="admin-bus-document-field" data-bus-document-row="registration_certificate"><strong>Registration certificate (RC) <em>Optional</em></strong><input aria-label="RC document number" placeholder="Document number" data-bus-document-number="registration_certificate" /><input aria-label="RC valid from" type="date" data-bus-valid-from="registration_certificate" /><input aria-label="RC valid to" type="date" data-bus-valid-to="registration_certificate" /><label className="admin-bus-upload-control"><span className="admin-bus-upload-state is-empty" data-bus-upload-state="registration_certificate" aria-hidden="true">＋</span><span data-bus-upload-label="registration_certificate">Select to upload</span><input id="currentBusRcFile" aria-label="Upload RC document" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" data-bus-document="registration_certificate" /></label><small data-bus-file-name="registration_certificate">No file selected</small></div>
                                    <div className="admin-bus-document-field" data-bus-document-row="permit"><strong>Vehicle permit <em>Optional</em></strong><input aria-label="Vehicle permit number" placeholder="Document number" data-bus-document-number="permit" /><input aria-label="Vehicle permit valid from" type="date" data-bus-valid-from="permit" /><input aria-label="Vehicle permit valid to" type="date" data-bus-valid-to="permit" /><label className="admin-bus-upload-control"><span className="admin-bus-upload-state is-empty" data-bus-upload-state="permit" aria-hidden="true">＋</span><span data-bus-upload-label="permit">Select to upload</span><input id="currentBusPermitFile" aria-label="Upload vehicle permit" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" data-bus-document="permit" /></label><small data-bus-file-name="permit">No file selected</small></div>
                                    <div className="admin-bus-document-field" data-bus-document-row="road_tax"><strong>Road tax receipt / certificate <em>Optional</em></strong><input aria-label="Road tax document number" placeholder="Document number" data-bus-document-number="road_tax" /><input aria-label="Road tax valid from" type="date" data-bus-valid-from="road_tax" /><input aria-label="Road tax valid to" type="date" data-bus-valid-to="road_tax" /><label className="admin-bus-upload-control"><span className="admin-bus-upload-state is-empty" data-bus-upload-state="road_tax" aria-hidden="true">＋</span><span data-bus-upload-label="road_tax">Select to upload</span><input id="currentBusRoadTaxFile" aria-label="Upload road tax document" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" data-bus-document="road_tax" /></label><small data-bus-file-name="road_tax">No file selected</small></div>
                                    <div className="admin-bus-document-field" data-bus-document-row="insurance"><strong>Insurance certificate <em>Optional</em></strong><input aria-label="Insurance document number" placeholder="Document number" data-bus-document-number="insurance" /><input aria-label="Insurance valid from" type="date" data-bus-valid-from="insurance" /><input aria-label="Insurance valid to" type="date" data-bus-valid-to="insurance" /><label className="admin-bus-upload-control"><span className="admin-bus-upload-state is-empty" data-bus-upload-state="insurance" aria-hidden="true">＋</span><span data-bus-upload-label="insurance">Select to upload</span><input id="currentBusInsuranceFile" aria-label="Upload insurance document" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" data-bus-document="insurance" /></label><small data-bus-file-name="insurance">No file selected</small></div>
                                    <div className="admin-bus-document-field" data-bus-document-row="fitness"><strong>Fitness certificate <em>Optional</em></strong><input aria-label="Fitness document number" placeholder="Document number" data-bus-document-number="fitness" /><input aria-label="Fitness valid from" type="date" data-bus-valid-from="fitness" /><input aria-label="Fitness valid to" type="date" data-bus-valid-to="fitness" /><label className="admin-bus-upload-control"><span className="admin-bus-upload-state is-empty" data-bus-upload-state="fitness" aria-hidden="true">＋</span><span data-bus-upload-label="fitness">Select to upload</span><input id="currentBusFitnessFile" aria-label="Upload fitness document" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" data-bus-document="fitness" /></label><small data-bus-file-name="fitness">No file selected</small></div>
                                    <div className="admin-bus-document-field" data-bus-document-row="puc"><strong>Pollution certificate (PUC) <em>Optional</em></strong><input aria-label="PUC document number" placeholder="Document number" data-bus-document-number="puc" /><input aria-label="PUC valid from" type="date" data-bus-valid-from="puc" /><input aria-label="PUC valid to" type="date" data-bus-valid-to="puc" /><label className="admin-bus-upload-control"><span className="admin-bus-upload-state is-empty" data-bus-upload-state="puc" aria-hidden="true">＋</span><span data-bus-upload-label="puc">Select to upload</span><input id="currentBusPucFile" aria-label="Upload PUC document" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" data-bus-document="puc" /></label><small data-bus-file-name="puc">No file selected</small></div>
                                  </div>
                                  <div id="currentBusDocuments" className="admin-bus-existing-documents" aria-live="polite" />
                                </div>
                              </section>
                              <div className="admin-bus-form-actions">
                                <button id="currentBusStepBack" type="button" className="row-action" hidden>Back</button>
                                <button id="currentBusStepNext" type="button" className="row-action is-positive">Continue</button>
                                <button id="currentBusStepSubmit" type="submit" className="row-action is-positive" hidden>Add Bus</button>
                                <button id="cancelCurrentBusForm" type="button" className="row-action">Cancel</button>
                              </div>
                            </form>
                          </section>
                        </div>
                        <div id="busDetailsScreen" hidden>
                          <button type="button" id="busDetailsBack" className="row-action" style={{margin: '0 0 16px'}}>← Back to buses</button>
                          <div className="operator-onboarding-heading"><div><h3 id="busDetailsTitle">Bus details</h3><p>Review bus information and uploaded supporting documents.</p></div><span className="operator-onboarding-tag">BUS REVIEW</span></div>
                          <section className="operator-onboarding-card"><div id="busDetailsContent" /></section>
                        </div>
                      </div>
                      <div className="admin-section-view" data-admin-view="conductors">
                        <section id="conductorOnboardingLanding">
                          <div className="operator-onboarding-heading">
                            <div><h3>Conductors</h3><p>Review conductor profiles submitted by operators. Verified profiles remain inactive until access is enabled.</p></div>
                            <span className="operator-onboarding-tag">FLEET MANAGEMENT</span>
                          </div>
                          <h4>Conductor records</h4>
                          <p className="operator-onboarding-intro">Requests awaiting review appear first. Open a profile to verify it or request corrections.</p>
                          <div id="currentConductors" />
                        </section>
                        <div id="conductorDetailsScreen" hidden>
                          <button type="button" id="conductorDetailsBack" className="row-action" style={{margin: '0 0 16px'}}>← Back to conductors</button>
                          <div className="operator-onboarding-heading"><div><h3 id="conductorDetailsTitle">Conductor details</h3><p>Review the operator-submitted contact details and verification status.</p></div><span className="operator-onboarding-tag">CONDUCTOR REVIEW</span></div>
                          <section className="operator-onboarding-card"><div id="conductorDetailsContent" /></section>
                        </div>
                        <div id="conductorEditScreen" hidden>
                          <button type="button" id="conductorEditBack" className="row-action" style={{margin: '0 0 16px'}}>← Back to conductors</button>
                          <div className="operator-onboarding-heading"><div><h3>Edit conductor</h3><p>Saving updated details sends the profile back to pending review.</p></div><span className="operator-onboarding-tag">FLEET DETAILS</span></div>
                          <section className="operator-onboarding-card">
                            <form id="conductorEditForm" className="admin-conductor-form operator-onboarding-form" noValidate>
                              <ol className="operator-onboarding-steps admin-conductor-steps" aria-label="Conductor form steps">
                                <li data-conductor-step-indicator={1} aria-current="step"><span>1</span> Contact &amp; staff</li>
                                <li data-conductor-step-indicator={2}><span>2</span> Personal details</li>
                                <li data-conductor-step-indicator={3}><span>3</span> Licence &amp; badge</li>
                              </ol>
                              <section data-conductor-step={1}>
                                <h4>Contact &amp; staff details</h4>
                                <p className="operator-onboarding-intro">Enter the conductor's work identity and contact information.</p>
                                <div className="operator-onboarding-grid">
                                  <div><label htmlFor="conductorEditName">Conductor name <em>Required</em></label><input id="conductorEditName" required maxLength={120} /></div>
                                  <div><label htmlFor="conductorEditStaffCode">Operator-issued Staff ID <em>Optional</em></label><input id="conductorEditStaffCode" type="text" maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_-]{0,31}" autoComplete="off" spellCheck="false" placeholder="Example: CT-014" title="Use 1–32 letters, numbers, hyphens or underscores" /></div>
                                  <div><label htmlFor="conductorEditEmail">Conductor email <em>Required</em></label><input id="conductorEditEmail" type="email" required maxLength={254} /></div>
                                  <div><label htmlFor="conductorEditPhone">Phone number <em>Optional</em></label><input id="conductorEditPhone" type="tel" maxLength={40} /></div>
                                </div>
                              </section>
                              <section data-conductor-step={2} hidden>
                                <h4>Personal &amp; emergency details</h4>
                                <p className="operator-onboarding-intro">These optional details support staff records and emergency contact.</p>
                                <div className="operator-onboarding-grid">
                                  <div><label htmlFor="conductorEditDateOfBirth">Date of birth <em>Optional</em></label><input id="conductorEditDateOfBirth" type="date" /></div>
                                  <div className="operator-onboarding-field--wide"><label htmlFor="conductorEditCurrentAddress">Current address <em>Optional</em></label><textarea id="conductorEditCurrentAddress" maxLength={500} rows={3} defaultValue={""} /></div>
                                  <div><label htmlFor="conductorEditEmergencyName">Emergency contact name <em>Optional</em></label><input id="conductorEditEmergencyName" maxLength={120} /></div>
                                  <div><label htmlFor="conductorEditEmergencyRelation">Emergency contact relationship <em>Optional</em></label><input id="conductorEditEmergencyRelation" maxLength={60} placeholder="Example: Parent" /></div>
                                  <div><label htmlFor="conductorEditEmergencyPhone">Emergency contact phone <em>Optional</em></label><input id="conductorEditEmergencyPhone" type="tel" maxLength={40} /></div>
                                </div>
                              </section>
                              <section data-conductor-step={3} hidden>
                                <h4>Conductor licence &amp; badge details</h4>
                                <p className="operator-onboarding-intro">Enter licence details where required for this service and state.</p>
                                <div className="operator-onboarding-grid">
                                  <div><label htmlFor="conductorEditLicenseNumber">Conductor licence number <em>Optional · enter with its issuing authority when required</em></label><input id="conductorEditLicenseNumber" maxLength={40} autoComplete="off" /></div>
                                  <div><label htmlFor="conductorEditLicenseAuthority">Licence issuing authority / RTO <em>Required with licence number</em></label><input id="conductorEditLicenseAuthority" maxLength={120} /></div>
                                  <div><label htmlFor="conductorEditLicenseValidUntil">Licence valid through <em>Optional</em></label><input id="conductorEditLicenseValidUntil" type="date" /></div>
                                  <div><label htmlFor="conductorEditBadgeNumber">Conductor badge number <em>Optional</em></label><input id="conductorEditBadgeNumber" maxLength={32} autoComplete="off" /></div>
                                </div>
                              </section>
                              <p className="operator-onboarding-help">Enter both emergency contact name and phone if provided. Personal details are used for staff records, admin verification and emergency contact. Do not enter Aadhaar, PAN, bank or medical details.</p>
                              <div className="operator-onboarding-actions admin-conductor-form-actions">
                                <button id="conductorEditStepBack" type="button" className="row-action is-view" hidden>Back</button>
                                <span className="operator-onboarding-spacer" />
                                <button id="conductorEditStepNext" type="button" className="row-action is-view">Continue</button>
                                <button id="conductorEditStepSubmit" type="submit" className="row-action is-positive" hidden>Save and send for review</button>
                              </div>
                            </form>
                          </section>
                        </div>
                      </div>
                      <div className="admin-section-view" data-admin-view="routes">
                        <h3>Routes</h3>
                        <p>Add and manage route directions. Stops and fares have their own tabs.</p>
                        <button id="openSharedRouteForm" type="button" className="row-action is-positive admin-form-trigger">Add route</button>
                        <form id="sharedRouteForm" hidden>
                          <label htmlFor="sharedRouteName">Route Name (for example, Shahdol to Rewa)</label>
                          <input id="sharedRouteName" list="sharedRouteSuggestions" placeholder="Search a route or add a new one" required />
                          <datalist id="sharedRouteSuggestions" />
                          <button type="submit">Add Route</button>
                          <button id="sharedRouteCancelEdit" type="button">Cancel</button>
                        </form>
                        <div id="sharedRoutesList" />
                      </div>
                      <div className="admin-section-view" data-admin-view="stops">
                        <h3>Route Stops</h3>
                        <p>Manage master stops, sequence, segment distance and travel time for each route.</p>
                        <div className="admin-card" id="sharedRouteStopsCard">
                          <h4>Route Master Stops</h4>
                          <button id="openSharedStopForm" type="button" className="row-action is-positive admin-form-trigger">Add stop</button>
                          <form id="sharedStopForm" hidden>
                            <label htmlFor="sharedStopRoute">Route</label><select id="sharedStopRoute" required />
                            <label htmlFor="sharedStopName">Stop Name</label><input id="sharedStopName" required />
                            <label htmlFor="sharedStopOrder">Stop Order</label><input id="sharedStopOrder" type="number" min={1} required />
                            <label htmlFor="sharedStopDistance" id="sharedStopDistanceLabel">Distance from previous stop (km)</label><input id="sharedStopDistance" type="number" min={0} step="0.01" defaultValue={0} required />
                            <label htmlFor="sharedStopDuration" id="sharedStopDurationLabel">Travel time from previous stop (HH:mm)</label><input id="sharedStopDuration" type="text" inputMode="numeric" placeholder="01:30" pattern="[0-9]{1,3}:[0-5][0-9]" defaultValue="00:00" required />
                            <small id="sharedStopSplitHint" aria-live="polite">Choose a route order. In-between insertions split distance and travel time evenly.</small>
                            <button id="sharedStopSubmit" type="submit">Add Stop</button>
                            <button id="sharedStopCancelEdit" type="button">Cancel</button>
                          </form>
                          <div id="sharedStopsList" />
                        </div>
                      </div>
                      <div className="admin-section-view" data-admin-view="route-fares">
                        <h3>Route Fares</h3>
                        <p>Manage boarding-to-destination fares for every bus category and review the seat fares produced by each sleeper layout.</p>
                        <div className="admin-card" id="sharedRouteFaresCard">
                          <h4>Bus Fares</h4>
                          <button id="openSharedFareForm" type="button" className="row-action is-positive admin-form-trigger">Add or update fare</button>
                          <form id="sharedFareForm" hidden>
                            <label htmlFor="sharedFareRoute">Route</label><select id="sharedFareRoute" required />
                            <label htmlFor="sharedFareType">Bus category</label>
                            <select id="sharedFareType" required>
                              <option>Non AC Seater</option><option>Non AC Seater + Sleeper</option><option>AC Seater</option><option>AC Seater + Sleeper</option>
                            </select>
                            <label htmlFor="sharedFareBoarding">Boarding stop</label><select id="sharedFareBoarding" required />
                            <label htmlFor="sharedFareDropping">Destination stop</label><select id="sharedFareDropping" required />
                            <label htmlFor="sharedFareAmount">Fare (₹) for selected category</label><input id="sharedFareAmount" type="number" min={10} step={10} required />
                            <small className="muted">Suggested from distance using ₹2/km, minimum ₹10, category rates, and rounding up to ₹10. You can edit this fare.</small>
                            <button type="submit">Save selected fare</button>
                            <button id="cancelSharedFareForm" type="button">Cancel</button>
                            <section className="shared-fare-matrix" aria-labelledby="sharedFareMatrixTitle">
                              <h5 id="sharedFareMatrixTitle">Update all bus categories</h5>
                              <p>Edit all four bus-category fares below. Single-deck and double-deck sleeper prices recalculate from these fares using the saved seat layout.</p>
                              <div className="shared-fare-matrix-grid">
                                <label>Non AC Seater (Ordinary)<input id="matrixFareNonAcSeater" type="number" min={10} step={10} /></label>
                                <label>Non AC Seater + Sleeper (lower seater)<input id="matrixFareNonAcCombo" type="number" min={10} step={10} /></label>
                                <label>AC Seater (Deluxe)<input id="matrixFareAcSeater" type="number" min={10} step={10} /></label>
                                <label>AC Seater + Sleeper (lower seater)<input id="matrixFareAcCombo" type="number" min={10} step={10} /></label>
                              </div>
                              <div className="shared-fare-layout-preview">
                                <strong>Fare by seat layout</strong>
                                <p id="sharedFareLayoutPreviewResult" aria-live="polite">Choose a route and stop pair to preview seat fares.</p>
                              </div>
                              <small className="muted">Night service adds 10% at booking. Single-deck sleeper berths and double-deck upper berths use the sleeper rate; lower-deck seats use the selected bus-category fare.</small>
                              <button id="saveSharedFareMatrix" type="button">Save all four category fares</button>
                            </section>
                          </form>
                          <div id="sharedFaresList" />
                        </div>
                      </div>
                      <div className="admin-section-view admin-route-requests" data-admin-view="operator-requests">
                        <div className="admin-route-requests-heading">
                          <div>
                            <span className="admin-route-requests-kicker">OPERATOR REVIEW QUEUE</span>
                            <h3>Route &amp; fare requests</h3>
                            <p>Review operator changes before applying them to the shared route catalog.</p>
                          </div>
                          <div className="admin-route-requests-tools">
                            <span id="operatorRouteRequestsCount" className="admin-route-requests-count">Loading</span>
                            <button id="refreshOperatorRouteRequests" type="button" className="row-action is-view">↻ Refresh</button>
                          </div>
                        </div>
                        <div id="operatorRouteRequestsList" className="admin-route-request-list" aria-live="polite" />
                      </div>
                      <div className="admin-section-view" data-admin-view="trips">
                        <h3>Trips Schedule</h3>
                        <button id="openCurrentTripForm" type="button" className="row-action is-positive admin-form-trigger">Create trip</button>
                        <form id="currentTripForm" hidden>
                          <label>Route</label><select id="currentTripRoute" required />
                          <label>Journey Date</label><input id="currentTripDate" type="date" required />
                          <label>Bus departure time</label><input id="currentTripDeparture" type="time" required />
                          <p id="currentTripArrivalPreview" className="muted" aria-live="polite">Destination arrival will be calculated from this route's saved travel times.</p>
                          <button type="submit">Create Trip &amp; Copy Stoppages</button>
                          <button id="cancelCurrentTripForm" type="button">Cancel</button>
                        </form>
                        <div id="currentTripsAdmin" />
                      </div>
                      <div className="admin-section-view" data-admin-view="notifications">
                        <div className="notification-heading-row">
                          <h3>Notifications</h3>
                          <div className="notification-actions">
                            <button id="refreshNotificationsBtn" className="notification-icon-button" type="button" aria-label="Refresh notifications" title="Refresh notifications">
                              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9a7 7 0 0 1 11.8-2L20 12M4 12l2.6 5a7 7 0 0 0 11.8-2" /></svg>
                            </button>
                            <button id="markAllNotificationsReadBtn" className="notification-icon-button" type="button" aria-label="Mark all notifications as read" title="Mark all as read">
                              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 6h10M4 12h8M4 18h6" /><path d="m15 16 2.2 2.2L21 14" /></svg>
                            </button>
                          </div>
                        </div>
                        <p>
                          Recent activity for new bookings, cancellations, and payment updates.
                        </p>
                        <div className="notification-toolbar">
                          <div className="notification-unread-summary">
                            <span className="notification-unread-dot" aria-hidden="true" />
                            <div><strong><span id="unreadNotificationCount">0</span> unread</strong><small>Recent system activity</small></div>
                          </div>
                          <label className="notification-filter-control" htmlFor="notificationFilter"><span>Show</span><select id="notificationFilter" className="notification-filter-select" aria-label="Filter notifications">
                              <option value="all">All Notifications</option>
                              <option value="new_booking">New Bookings</option>
                              <option value="booking_cancelled">Cancellations</option>
                              <option value="payment_status_changed">Payment Updates</option>
                            </select></label>
                        </div>
                        <div id="adminNotifications" className="admin-notification-list" aria-live="polite">
                          Loading notifications...
                        </div>
                      </div>
                      <div className="admin-section-view" data-admin-view="reports">
                        <div className="admin-report-heading">
                          <div><h3>Booking &amp; Revenue Reports</h3><p>Track booking volume, collections and outstanding payments for the selected period.</p></div>
                          <div className="admin-report-controls">
                            <label htmlFor="bookingReportPeriod"><span>Report period</span><select id="bookingReportPeriod"><option value="today">Today</option><option value="week">Last 7 days</option><option value="month" selected>This month</option></select></label>
                            <button id="refreshBookingReportsBtn" type="button" className="row-action is-view">↻ Refresh</button>
                          </div>
                        </div>
                        <div id="adminBookingReports" className="admin-report-summary" aria-live="polite" />
                      </div>
                      <div className="admin-section-view" data-admin-view="bookings">
                        <h3>All Bookings</h3>
                        <p>Search and review ticket, payment and journey details across all customer bookings.</p>
                        <div id="adminBookings" />
                      </div>
                      <div className="admin-section-view" data-admin-view="customers">
                        <div className="customer-batua-heading">
                          <div>
                            <span className="admin-overview-eyebrow">CUSTOMER MANAGEMENT</span>
                            <h3>Customers</h3>
                            <p>Search customer accounts and review their booking activity.</p>
                          </div>
                          <div className="customer-profile-heading-actions"><button id="openCustomerOnboarding" className="row-action is-positive" type="button">＋ Add customer</button><button id="refreshCustomers" className="row-action is-view" type="button">↻ Refresh</button></div>
                        </div>
                        <form id="customerOnboardingForm" className="customer-profile-form" hidden>
                          <div className="customer-profile-form-heading"><div><h4>Customer onboarding</h4><p>Send a secure account invitation. The customer sets their own password.</p></div><button id="closeCustomerOnboarding" className="row-action is-view" type="button">Close</button></div>
                          <div className="customer-profile-form-grid">
                            <label>Full name<input id="customerOnboardName" name="full_name" type="text" maxLength={100} autoComplete="name" required /></label>
                            <label>Email address<input id="customerOnboardEmail" name="email" type="email" maxLength={254} autoComplete="email" required /></label>
                            <label>Mobile number (optional)<input id="customerOnboardMobile" name="mobile" type="tel" maxLength={16} autoComplete="tel" placeholder="10 digit mobile" /></label>
                          </div>
                          <button id="sendCustomerInvite" className="row-action is-positive" type="submit">Send invitation</button>
                          <p id="customerOnboardStatus" role="status" aria-live="polite" />
                        </form>
                        <div className="customer-batua-toolbar">
                          <label htmlFor="customerDirectorySearch">Find customer</label>
                          <input id="customerDirectorySearch" type="search" autoComplete="off" placeholder="Name, email or mobile" />
                          <label htmlFor="customerDirectoryPageSize">Rows</label>
                          <select id="customerDirectoryPageSize" aria-label="Customers per page"><option value={25}>25</option><option value={50} selected>50</option><option value={100}>100</option></select>
                          <span id="customerDirectoryCount" aria-live="polite">Customers will appear here.</span>
                        </div>
                        <div className="customer-batua-stats customer-directory-stats" aria-label="Customer directory summary">
                          <div><span>Loaded customers</span><strong id="customerDirectoryStatLoaded">0</strong><small>of matched customers</small></div>
                          <div><span>With bookings</span><strong id="customerDirectoryStatBooked">0</strong><small>loaded customers</small></div>
                          <div><span>Bookings</span><strong id="customerDirectoryStatBookings">0</strong><small>for loaded customers</small></div>
                        </div>
                        <div className="data-table-wrap customer-batua-table-wrap">
                          <table className="data-table customer-batua-table customer-directory-table">
                            <thead><tr><th>Name</th><th>Email</th><th>Mobile</th><th>Last Login</th><th>Actions</th></tr></thead>
                            <tbody id="customerDirectoryRows"><tr><td colSpan={5}>Select Customers to load customer accounts.</td></tr></tbody>
                          </table>
                        </div>
                        <div className="customer-batua-pager">
                          <span id="customerDirectoryPageLabel" />
                          <button id="customerDirectoryLoadMore" className="row-action is-view" type="button" hidden>Load more</button>
                        </div>
                        <section id="customerProfileDetail" className="customer-profile-detail" hidden aria-labelledby="customerProfileTitle">
                          <div className="customer-profile-detail-heading"><div><span className="admin-overview-eyebrow">CUSTOMER PROFILE</span><h4 id="customerProfileTitle">Customer</h4><p id="customerProfileMeta" /></div><div className="customer-profile-detail-actions"><button id="closeCustomerProfile" className="row-action is-view" type="button">Close</button></div></div>
                          <div className="customer-profile-state"><span>Account status</span><strong id="customerProfileState">Loading…</strong><span id="customerProfileVerified" /></div>
                          <div className="customer-profile-times"><span>Joined <strong id="customerProfileJoined">—</strong></span><span>Last sign-in <strong id="customerProfileLastSignIn">—</strong></span></div>
                          <form id="customerProfileForm" className="customer-profile-form">
                            <p>Update the customer’s name and mobile number. Login email is read-only because changes need email verification.</p>
                            <div className="customer-profile-form-grid">
                              <label>Full name<input id="customerProfileName" name="full_name" type="text" maxLength={100} required /></label>
                              <label>Email address<input id="customerProfileEmail" name="email" type="email" readOnly /></label>
                              <label>Mobile number<input id="customerProfileMobile" name="mobile" type="tel" maxLength={16} /></label>
                            </div>
                            <button id="saveCustomerProfile" className="row-action is-positive" type="submit">Save profile</button>
                            <p id="customerProfileFormStatus" role="status" aria-live="polite" />
                          </form>
                          <div className="customer-profile-actions"><button id="viewCustomerBookings" className="row-action is-view" type="button">View bookings</button><button id="openCustomerBatua" className="row-action is-view" type="button">Open Batua</button><button id="sendCustomerPasswordReset" className="row-action is-view" type="button">Send password reset</button><button id="toggleCustomerAccess" className="row-action is-warning" type="button">Deactivate account</button></div>
                        </section>
                        <div id="customerDirectoryMessage" className="customer-batua-message" role="status" aria-live="polite" />
                      </div>
                      <div className="admin-section-view" data-admin-view="customer-batua">
                        <div className="customer-batua-heading">
                          <div>
                            <span className="admin-overview-eyebrow">CUSTOMER MANAGEMENT</span>
                            <h3>Batua</h3>
                            <p>Manage promotional balances and review each customer’s audited Batua history.</p>
                          </div>
                          <button id="refreshCustomerBatua" className="row-action is-view" type="button">↻ Refresh</button>
                        </div>
                        <div className="customer-batua-notice" role="note">
                          <strong>Batua is promotional only</strong>
                          <span>No customer top-ups, cash withdrawal or cash transfers. Every admin adjustment is recorded in an append-only history with its reason.</span>
                        </div>
                        <div className="customer-batua-toolbar">
                          <label htmlFor="customerBatuaSearch">Find customer</label>
                          <input id="customerBatuaSearch" type="search" autoComplete="off" placeholder="Name, email or mobile" />
                          <label htmlFor="customerBatuaPageSize">Rows</label>
                          <select id="customerBatuaPageSize" aria-label="Customers per page"><option value={25}>25</option><option value={50} selected>50</option><option value={100}>100</option></select>
                          <span id="customerBatuaCount" aria-live="polite">Customers will appear here.</span>
                        </div>
                        <div className="customer-batua-stats" aria-label="Customer list summary">
                          <div><span>Loaded accounts</span><strong id="customerBatuaStatLoaded">0</strong><small>of matched customers</small></div>
                          <div><span>With Batua</span><strong id="customerBatuaStatAccounts">0</strong><small>loaded accounts</small></div>
                          <div><span>Bookings</span><strong id="customerBatuaStatBookings">0</strong><small>for loaded accounts</small></div>
                          <div><span>Batua balance</span><strong id="customerBatuaStatBalance">₹0.00</strong><small>for loaded accounts</small></div>
                        </div>
                        <div className="data-table-wrap customer-batua-table-wrap">
                          <table className="data-table customer-batua-table">
                            <thead><tr><th>Customer</th><th>Contact</th><th>Bookings</th><th>Batua balance</th><th>Reward entries</th><th>Latest booking</th><th>Action</th></tr></thead>
                            <tbody id="customerBatuaRows"><tr><td colSpan={7}>Select this tab to load customer accounts.</td></tr></tbody>
                          </table>
                        </div>
                        <div className="customer-batua-pager">
                          <span id="customerBatuaPageLabel" />
                          <button id="customerBatuaLoadMore" className="row-action is-view" type="button" hidden>Load more</button>
                        </div>
                        <section id="customerBatuaDetail" className="customer-batua-detail" aria-labelledby="customerBatuaDetailTitle" hidden>
                          <div className="customer-batua-detail-heading">
                            <div><span className="admin-overview-eyebrow">BATUA ACCOUNT</span><h4 id="customerBatuaDetailTitle">Customer</h4><p id="customerBatuaDetailContact" /></div>
                            <div className="customer-batua-detail-actions"><button id="closeCustomerBatuaDetail" className="row-action is-view" type="button">Close</button></div>
                          </div>
                          <div className="customer-batua-detail-stats">
                            <div><span>Bookings</span><strong id="customerBatuaDetailBookings">0</strong></div>
                            <div><span>Latest booking</span><strong id="customerBatuaDetailLatest">No bookings yet</strong></div>
                            <div><span>Reward entries</span><strong id="customerBatuaDetailEntries">0</strong></div>
                          </div>
                          <div className="customer-batua-current"><span>Current Batua balance</span><strong id="customerBatuaCurrentBalance">₹0.00</strong></div>
                          <form id="customerBatuaAdjustmentForm" className="customer-batua-adjustment">
                            <h4>Adjust Batua balance</h4>
                            <p>Use a positive amount to issue Batua credits or a negative amount to reverse unused credits. Balance cannot go below zero.</p>
                            <div className="customer-batua-form-grid">
                              <label>Adjustment (₹)<input id="customerBatuaDelta" type="number" step="0.01" required placeholder="250 or -50" /></label>
                              <label>Reason<input id="customerBatuaReason" type="text" minLength={3} maxLength={300} required placeholder="Offer, goodwill credit, or correction" /></label>
                            </div>
                            <button id="saveCustomerBatuaAdjustment" className="row-action is-positive" type="submit">Save Batua adjustment</button>
                            <p id="customerBatuaFormStatus" role="status" aria-live="polite" />
                          </form>
                          <div className="customer-batua-history-heading"><h4>Adjustment history</h4><span>Newest first</span></div>
                          <div className="data-table-wrap customer-batua-history-wrap"><table className="data-table"><thead><tr><th>Date</th><th>Adjustment</th><th>Reason</th><th>Admin ID</th></tr></thead><tbody id="customerBatuaHistoryRows"><tr><td colSpan={4}>Select a customer to see Batua history.</td></tr></tbody></table></div>
                        </section>
                        <div id="customerBatuaMessage" className="customer-batua-message" role="status" aria-live="polite" />
                      </div>
                      <div className="admin-section-view" data-admin-view="payments-settlements">
                        <div className="money-center-heading">
                          <div><span className="admin-overview-eyebrow">CASHFREE EASY SPLIT</span><h3>Payments &amp; Settlements</h3><p>UPI collections, platform commission, operator splits and Cashfree settlement reconciliation.</p></div>
                          <div className="money-center-actions"><button id="refreshMoneyCenter" type="button">↻ Refresh</button><button id="exportMoneyReport" type="button">Download CSV</button></div>
                        </div>
                        <div className="money-center-toolbar">
                          <label>From <input id="moneyDateFrom" type="date" /></label>
                          <label>To <input id="moneyDateTo" type="date" /></label>
                          <label>Search <input id="moneySearch" className="admin-data-search" type="search" placeholder="Order ID, PNR or operator" /></label>
                          <span id="moneyCommissionSummary" className="money-center-commission">Platform fee 7% · Operator share 93%</span>
                        </div>
                        <div className="money-center-tabs" role="tablist" aria-label="Payments and settlements sections">
                          <button type="button" className="is-active" data-money-tab="overview" role="tab" aria-selected="true">Overview</button>
                          <button type="button" data-money-tab="payments" role="tab" aria-selected="false">Payments &amp; splits</button>
                          <button type="button" data-money-tab="vendors" role="tab" aria-selected="false">Vendors &amp; schedules</button>
                          <button type="button" data-money-tab="reports" role="tab" aria-selected="false">Reports &amp; actions</button>
                        </div>
                        <div className="money-center-panel is-active" data-money-panel="overview">
                          <div className="money-center-stats">
                            <article><span>UPI collection</span><strong id="moneyTotalCollected">₹0</strong><small id="moneyPaidCount">0 paid orders</small></article>
                            <article><span>Platform commission</span><strong id="moneyPlatformTotal">₹0</strong><small>7% on successful orders</small></article>
                            <article><span>Operator share</span><strong id="moneyOperatorTotal">₹0</strong><small>93% of successful orders</small></article>
                            <article><span>Awaiting split</span><strong id="moneyPendingCount">0</strong><small id="moneyPendingAmount">₹0 operator share</small></article>
                            <article><span>Split submitted</span><strong id="moneySubmittedCount">0</strong><small id="moneySubmittedAmount">₹0 operator share</small></article>
                            <article><span>Settled / needs attention</span><strong id="moneySettledCount">0 / 0</strong><small id="moneySettledAmount">₹0 settled</small></article>
                          </div>
                          <div className="money-center-workflow"><strong>Automatic payment trigger</strong><span>UPI payment verified → wait 2 minutes → split request → default vendor cycle T+1 → reconcile status and UTR. Orders stay held until the operator's Cashfree vendor is active, then release automatically.</span><button id="processDueMoneySettlements" type="button">Process due settlement queue</button></div>
                          <div className="money-center-table-wrap"><h4>Latest payment and settlement activity</h4><div id="moneyOverviewTable" /></div>
                        </div>
                        <div className="money-center-panel" data-money-panel="payments" hidden>
                          <div className="money-center-filter-row"><label>Payment <select id="moneyPaymentFilter"><option value="all">All payment states</option><option value="SUCCESS">Paid</option><option value="FAILED">Failed</option><option value="PENDING">Pending</option></select></label><label>Settlement <select id="moneySettlementFilter"><option value="all">All settlement states</option><option value="awaiting_payment">Awaiting payment</option><option value="waiting_window">Waiting window</option><option value="processing">Processing</option><option value="submitted">Split submitted</option><option value="settled">Settled</option><option value="failed">Failed</option><option value="blocked">Held for vendor setup</option><option value="not_linked">Not linked</option></select></label></div>
                          <div id="moneyPaymentsTable" />
                        </div>
                        <div className="money-center-panel" data-money-panel="vendors" hidden>
                          <p className="money-center-note">Bank account numbers stay private. New vendors default to T+1 (schedule 1). This view shows Cashfree vendor status and the current settlement schedule only.</p>
                          <div id="moneyVendorsTable" />
                        </div>
                        <div className="money-center-panel" data-money-panel="reports" hidden>
                          <div className="money-center-workflow"><strong>Cashfree actions &amp; reconciliation</strong><span>Reconcile an order to fetch Easy Split and vendor reconciliation data. Failed or blocked splits can be retried after the vendor is ACTIVE.</span></div>
                          <div id="moneyReportsSummary" className="money-reports-summary" />
                          <div id="moneyReportsTable" />
                        </div>
                        <div id="moneyCenterMessage" className="money-center-message" role="status" aria-live="polite">Loading settlement data…</div>
                      </div>
                      <div className="admin-section-view" data-admin-view="booking-delete">
                        <hr />
                        <h3>Delete Booking</h3>
                        <p>Enter a booking PNR to permanently remove that booking and its linked seat records.</p>
                        <button id="openAdminDeleteBookingForm" type="button" className="row-action danger admin-form-trigger">Open delete form</button>
                        <form id="adminDeleteBookingForm" hidden>
                          <label htmlFor="adminDeleteBookingPnr">Booking PNR</label>
                          <input id="adminDeleteBookingPnr" type="text" required autoComplete="off" spellCheck="false" placeholder="Enter booking PNR" />
                          <button id="adminDeleteBookingBtn" type="submit" className="danger">Delete Booking</button>
                          <button id="cancelAdminDeleteBookingForm" type="button">Cancel</button>
                          <p id="adminDeleteBookingMessage" role="status" aria-live="polite" />
                        </form>
                      </div>
                      <div className="admin-section-view" data-admin-view="backup">
                        <div className="admin-backup-heading">
                          <div>
                            <span className="admin-backup-kicker">DATA MANAGEMENT</span>
                            <h3>Backup &amp; restore</h3>
                            <p>Download a copy of your booking data or restore it from a saved JSON backup.</p>
                          </div>
                        </div>
                        <section className="admin-backup-section" aria-labelledby="backupExportTitle">
                          <div className="admin-backup-section-copy">
                            <h4 id="backupExportTitle">Export data</h4>
                            <p>Choose a spreadsheet export for bookings or a complete JSON backup.</p>
                          </div>
                          <div className="admin-backup-actions">
                            <button id="exportBookingsBtn" className="row-action is-positive" type="button">Export bookings CSV</button>
                            <button id="backupDataBtn" className="row-action" type="button">Download full backup</button>
                          </div>
                        </section>
                        <div className="admin-backup-separator" aria-hidden="true" />
                        <section className="admin-backup-section admin-backup-restore" aria-labelledby="backupRestoreTitle">
                          <div className="admin-backup-section-copy">
                            <h4 id="backupRestoreTitle">Restore from backup</h4>
                            <p>Select a JSON backup file to begin restoring your saved data.</p>
                          </div>
                          <div className="backup-upload-box">
                            <label htmlFor="restoreBackupFile" className="backup-file-label">
                              <span className="backup-upload-icon" aria-hidden="true">↑</span>
                              <span>
                                <strong>Choose JSON file</strong>
                                <small>Browse your device for a backup</small>
                              </span>
                            </label>
                            <input type="file" id="restoreBackupFile" accept=".json,application/json" hidden />
                            <div className="admin-backup-restore-actions">
                              <span id="backupFileName" className="backup-file-name">No file selected</span>
                              <button id="restoreBackupBtn" className="row-action is-warning" type="button">Restore backup</button>
                            </div>
                            <p id="restoreMessage" role="status" aria-live="polite" />
                          </div>
                        </section>
                      </div>
                      <div className="admin-section-view" data-admin-view="home-promo">
                        <div className="promo-admin-heading">
                          <span className="promo-admin-kicker">CUSTOMER APP</span>
                          <h3>Home promo card</h3>
                          <p>Update the banner customers see in the BusTrip app. Changes publish to all customers after saving.</p>
                        </div>
                        <div className="promo-admin-grid">
                          <button id="openAdminHomePromoForm" type="button" className="row-action is-edit admin-form-trigger">Edit home promo</button>
                          <form id="adminHomePromoForm" className="promo-admin-form" hidden>
                            <label className="promo-admin-toggle"><input id="adminPromoEnabled" type="checkbox" defaultChecked /> Show this promo in the customer app</label>
                            <label htmlFor="adminPromoEyebrow">Small label</label><input id="adminPromoEyebrow" maxLength={36} required />
                            <label htmlFor="adminPromoTitle">Headline</label><input id="adminPromoTitle" maxLength={72} required />
                            <label htmlFor="adminPromoSubtitle">Description</label><textarea id="adminPromoSubtitle" maxLength={140} rows={3} defaultValue={""} />
                            <label htmlFor="adminPromoCta">Action label</label><input id="adminPromoCta" maxLength={28} required />
                            <label htmlFor="adminPromoLink">Clickable destination (optional)</label><input id="adminPromoLink" type="url" placeholder="https://example.com/offer" />
                            <p className="promo-admin-hint">Leave the destination blank to send customers to bus search. Use a full http:// or https:// URL.</p>
                            <div className="promo-admin-actions"><button id="adminPromoSave" type="submit">Save &amp; publish</button><button id="cancelAdminHomePromoForm" type="button">Cancel</button><span id="adminPromoStatus" role="status" aria-live="polite" /></div>
                          </form>
                          <div className="promo-admin-preview-wrap"><span className="promo-admin-preview-label">LIVE PREVIEW</span><article className="promo-admin-preview" id="adminPromoPreview"><span id="adminPromoPreviewEyebrow" /><strong id="adminPromoPreviewTitle" /><p id="adminPromoPreviewSubtitle" /><span className="promo-admin-preview-cta" id="adminPromoPreviewCta" /><span className="promo-admin-bus" aria-hidden="true">🚌</span></article></div>
                        </div>
                        <div className="promo-admin-heading" style={{marginTop: 34}}>
                          <span className="promo-admin-kicker">LIVE CAMPAIGNS</span>
                          <h3>Seasonal greetings &amp; announcements</h3>
                          <p>Publish festival greetings, important updates, offers or promos to the customer app without releasing a new app version.</p>
                        </div>
                        <div className="promo-admin-grid">
                          <button id="openAdminCampaignForm" type="button" className="row-action is-edit admin-form-trigger">Edit campaign</button>
                          <form id="adminCampaignForm" className="promo-admin-form" hidden>
                            <label className="promo-admin-toggle"><input id="adminCampaignEnabled" type="checkbox" /> Show this campaign in the customer app</label>
                            <label htmlFor="adminCampaignType">Campaign type</label>
                            <select id="adminCampaignType"><option value="greeting">Greeting</option><option value="festival">Festival</option><option value="update">Service update</option><option value="offer">Offer</option><option value="promo">Promotion</option></select>
                            <label className="promo-admin-toggle"><input id="adminCampaignShowOnLaunch" type="checkbox" defaultChecked /> Show a welcome panel when the app opens</label>
                            <label htmlFor="adminCampaignTitle">Title</label><input id="adminCampaignTitle" maxLength={72} placeholder="Happy Diwali!" />
                            <label htmlFor="adminCampaignMessage">Message</label><textarea id="adminCampaignMessage" maxLength={220} rows={3} placeholder="Wishing you a bright and joyful journey this festive season." defaultValue={""} />
                            <label htmlFor="adminCampaignCta">Action label</label><input id="adminCampaignCta" maxLength={28} placeholder="Explore offers" />
                            <label htmlFor="adminCampaignLink">Clickable destination (optional)</label><input id="adminCampaignLink" type="url" placeholder="https://example.com/offer" />
                            <p className="promo-admin-hint">Enabled campaigns appear on Home. This option also presents the greeting after the native splash screen each time the app is opened. Leave the link blank to scroll to bus search.</p>
                            <div className="promo-admin-actions"><button id="adminCampaignSave" type="submit">Publish campaign</button><button id="cancelAdminCampaignForm" type="button">Cancel</button><span id="adminCampaignStatus" role="status" aria-live="polite" /></div>
                          </form>
                          <div className="promo-admin-preview-wrap"><span className="promo-admin-preview-label">CAMPAIGN PREVIEW</span><article className="promo-admin-preview" id="adminCampaignPreview"><span id="adminCampaignPreviewType">FESTIVAL GREETING</span><strong id="adminCampaignPreviewTitle">Happy Diwali!</strong><p id="adminCampaignPreviewMessage">Wishing you a bright and joyful journey this festive season.</p><span className="promo-admin-preview-cta" id="adminCampaignPreviewCta">Explore offers</span><span className="promo-admin-bus" aria-hidden="true">✦</span></article></div>
                        </div>
                      </div>
                    </div>
                  </div></section>
              </main>
              <footer className="site-footer" aria-label="BusTrip footer">
                <div className="site-footer__grid">
                  <div className="site-footer__brand-block">
                    <div className="site-footer__brand"><img className="site-footer__mark" src="./assets/bustrip-mark.svg" alt="" aria-hidden="true" /><div><strong>BusTrip</strong><span>Bus booking made simpler</span></div></div>
                    <p className="site-footer__intro">A booking and trip-management platform by Sukanya IT Support, helping passengers and bus teams stay connected throughout the journey.</p>
                  </div>
                  <div>
                    <h2 className="site-footer__title">Information</h2>
                    <nav className="site-footer__links" aria-label="Legal links">
                      <a href="./legal.html#terms">Terms of Use</a>
                      <a href="./legal.html#privacy">Privacy Policy</a>
                      <a href="./legal.html#cancellation">Cancellation &amp; Refunds</a>
                      <a href="./legal.html#contact">Grievance Contact</a>
                    </nav>
                  </div>
                  <div>
                    <h2 className="site-footer__title">Help Desk</h2>
                    <div className="site-footer__contact">
                      <a href="tel:+919691532315"><span aria-hidden="true">☎</span> +91 96915 32315</a>
                      <a href="mailto:ddz.jsn@gmail.com"><span aria-hidden="true">✉</span> ddz.jsn@gmail.com</a>
                      <div className="site-footer__address"><img src="./assets/india-flag.svg" alt="India" /><address>Below ICICI Bank, Beohari, Dist.- Shahdol, (M.P.) - 484771</address></div>
                    </div>
                  </div>
                </div>
                <div className="site-footer__bottom">
                  <p className="site-footer__copyright">© 2026 <strong>Sukanya IT Support</strong>. All rights reserved.</p>
                  <p>Founded by Deepesh Tiwari · Beohari, Shahdol, Madhya Pradesh</p>
                </div>
              </footer>
            </div>
      
</main></>}
