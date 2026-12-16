/* BUSTRIP CUSTOMER ENGINE */
      (() => {
        const API = SUPABASE_URL.replace(/\/$/, "") + "/rest/v1";
        const headers = {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: "Bearer " + SUPABASE_PUBLISHABLE_KEY,
          "Content-Type": "application/json",
        };
        let bookingSessionRefresh = null;
        async function freshBookingAuthSession() {
          const current = readDemoAuthSession();
          if (!current?.access_token) return null;
          const expiry = Number(current.expires_at || 0);
          if (!expiry || expiry > Math.floor(Date.now() / 1000) + 60) return current;
          if (!current.refresh_token) return null;
          if (!bookingSessionRefresh) {
            bookingSessionRefresh = fetch(SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/token?grant_type=refresh_token", {
              method: "POST",
              headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
              body: JSON.stringify({ refresh_token: current.refresh_token }),
            }).then(async (response) => {
              const data = await response.json().catch(() => ({}));
              if (!response.ok || !data.access_token || !data.refresh_token) throw new Error("Your session expired. Please sign in again.");
              if (!data.expires_at && data.expires_in) data.expires_at = Math.floor(Date.now() / 1000) + Number(data.expires_in);
              localStorage.setItem(CUSTOMER_SESSION_KEY, JSON.stringify(data));
              return { ...data, email: data.user?.email || "", userId: data.user?.id || "" };
            }).finally(() => { bookingSessionRefresh = null; });
          }
          return bookingSessionRefresh;
        }
        let currentTrips = [],
          currentTrip = null,
          pendingAuthTrip = null,
          currentStops = [],
          currentFares = [],
          currentBookedSegments = [],
          reviewPeople = [],
          passengerSeatKey = "";
        let bookingPopupTimer = null;
        let activePaymentBooking = null, activePaymentPayload = null, activePaymentOrder = null, paymentSuccessTimer = null, paymentVerificationInProgress = false, cashfreeCheckoutInProgress = false, razorpayCheckoutOpen = false;
        let currentBoarding = null,
          currentDropping = null,
          currentFare = 0,
          reviewFare = 0;
        const q = $;
        async function rest(path, accessToken = "") {
          const auth = accessToken ? null : await freshBookingAuthSession();
          const requestHeaders = { ...headers, ...(accessToken || auth?.access_token ? { Authorization: "Bearer " + (accessToken || auth.access_token) } : {}) };
          const r = await fetch(API + path, { headers: requestHeaders });
          const t = await r.text();
          let d;
          try {
            d = t ? JSON.parse(t) : [];
          } catch {
            d = t;
          }
          if (!r.ok) throw new Error(d?.message || d?.details || String(d));
          return d;
        }
        async function rpc(name, payload) {
          const auth = await freshBookingAuthSession();
          const requestHeaders = {
            ...headers,
            Authorization:
              "Bearer " + (auth?.access_token || SUPABASE_PUBLISHABLE_KEY),
          };
          const r = await fetch(API + "/rpc/" + name, {
            method: "POST",
            headers: requestHeaders,
            body: JSON.stringify(payload),
          });
          const t = await r.text();
          let d;
          try {
            d = t ? JSON.parse(t) : null;
          } catch {
            d = t;
          }
          if (!r.ok) throw new Error(d?.message || d?.details || String(d));
          return d;
        }
        let cashfreeSdkPromise = null;
        async function ensureCashfreeSdk() {
          if (window.Cashfree) return window.Cashfree;
          if (!cashfreeSdkPromise) {
            cashfreeSdkPromise = new Promise((resolve, reject) => {
              const script = document.createElement("script");
              script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
              script.async = true;
              script.onload = () => window.Cashfree ? resolve(window.Cashfree) : reject(new Error("Cashfree Checkout did not initialize."));
              script.onerror = () => reject(new Error("Cashfree Checkout could not load. Check your connection and retry."));
              document.head.appendChild(script);
            }).catch((error) => { cashfreeSdkPromise = null; throw error; });
          }
          return cashfreeSdkPromise;
        }
        async function bookingPaymentFunction(name, payload) {
          const auth = await freshBookingAuthSession();
          if (!auth?.access_token) throw new Error("Please sign in again before paying.");
          const response = await fetch(SUPABASE_URL.replace(/\/$/, "") + "/functions/v1/" + name, {
            method: "POST",
            headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: "Bearer " + auth.access_token, "Content-Type": "application/json" },
            body: JSON.stringify(payload || {}),
          });
          const raw = await response.text();
          let data = {};
          try { data = raw ? JSON.parse(raw) : {}; } catch { data = { error: raw }; }
          if (!response.ok) throw new Error(data.error || data.message || data.details || "Secure payment request failed.");
          return data;
        }
        let razorpaySdkPromise = null;
        async function ensureRazorpaySdk() {
          if (window.Razorpay) return window.Razorpay;
          if (!razorpaySdkPromise) {
            razorpaySdkPromise = new Promise((resolve, reject) => {
              const script = document.createElement("script");
              script.src = "https://checkout.razorpay.com/v1/checkout.js";
              script.async = true;
              script.onload = () => window.Razorpay ? resolve(window.Razorpay) : reject(new Error("Razorpay Checkout did not initialize."));
              script.onerror = () => reject(new Error("Razorpay Checkout could not load. Check your connection and retry."));
              document.head.appendChild(script);
            }).catch((error) => { razorpaySdkPromise = null; throw error; });
          }
          return razorpaySdkPromise;
        }
        function showBookingPopup(message, isError = false) {
          if (bookingPopupTimer) clearTimeout(bookingPopupTimer);
          document.querySelectorAll(".booking-popup-message").forEach((node) => node.remove());
          const popup = document.createElement("div");
          popup.className = "booking-popup-message" + (isError ? " error" : "");
          popup.setAttribute("role", isError ? "alert" : "status");
          popup.setAttribute("aria-live", isError ? "assertive" : "polite");
          const mark = document.createElement("span");
          mark.className = "popup-mark";
          mark.textContent = isError ? "!" : "✓";
          const copy = document.createElement("span");
          copy.className = "popup-copy";
          copy.textContent = message;
          const close = document.createElement("button");
          close.type = "button";
          close.className = "popup-dismiss";
          close.setAttribute("aria-label", "Dismiss message");
          close.textContent = "×";
          close.addEventListener("click", () => {
            if (bookingPopupTimer) clearTimeout(bookingPopupTimer);
            popup.classList.remove("visible");
            setTimeout(() => popup.remove(), 200);
          });
          popup.append(mark, copy, close);
          document.body.appendChild(popup);
          requestAnimationFrame(() => popup.classList.add("visible"));
          bookingPopupTimer = setTimeout(() => {
            popup.classList.remove("visible");
            setTimeout(() => popup.remove(), 200);
          }, 4200);
        }
        const esc = (v) => encodeURIComponent(String(v));
        const stopTime = (stop, field) => stop?.[field] || "—";
        const busLayoutValue = (bus) => String(bus?.seat_layout || "2x2").trim().toLowerCase();
        const isSleeperCombo = (bus) => /seater\s*\+\s*sleeper/i.test(String(bus?.bus_type || ""));
        const lowerDeckSeatCount = (bus) => Math.ceil(Number(bus?.total_seats || 0) / 2);
        const upperSleeperSeatCount = (bus) => {
          const configured = Number(busLayoutValue(bus).split(":")[4]);
          return Number.isInteger(configured) && configured > 0 ? configured : lowerDeckSeatCount(bus);
        };
        const isSleeperSeat = (seatId, bus) => {
          const layout = busLayoutValue(bus);
          if (layout.startsWith("single_deck:")) return true;
          if (layout === "sleeper") return true;
          if (layout === "mixed") return Number(seatId) <= upperSleeperSeatCount(bus);
          if (layout.startsWith("double_deck:")) return Number(seatId) <= upperSleeperSeatCount(bus);
          return false;
        };
        const displaySeatLabel = (seatId, bus = currentTrip?.bus) => {
          const layout = busLayoutValue(bus);
          const number = Number(seatId);
          if (layout.startsWith("single_deck:")) return "S" + number;
          if (layout.startsWith("double_deck:") && number > lowerDeckSeatCount(bus)) return "S" + (number - lowerDeckSeatCount(bus));
          return String(number);
        };
        const seatFareForId = (seatId) => {
          if (!currentTrip || currentFare <= 0) return 0;
          const type = String(currentTrip.bus?.bus_type || "").trim().toLowerCase();
          let multiplier = 1;
          if (isSleeperCombo(currentTrip.bus)) {
            const sleeper = isSleeperSeat(seatId, currentTrip.bus);
            if (type.startsWith("non ac")) multiplier = sleeper ? (1.4 / 1.25) : 1;
            else if (type.startsWith("ac")) multiplier = sleeper ? (1.75 / 1.5) : 1;
          }
          const boardingStop = currentStops.find((stop) => String(stop.id) === String(currentBoarding));
          const departure = String(boardingStop?.departure_time || "");
          const hour = Number(departure.slice(0, 2));
          const isNightService = Number.isFinite(hour) && (hour >= 20 || hour < 5);
          const stops = currentStops.slice().sort((a, b) => Number(a.stop_order) - Number(b.stop_order));
          const from = stops.findIndex((stop) => String(stop.id) === String(currentBoarding));
          const to = stops.findIndex((stop) => String(stop.id) === String(currentDropping));
          const distanceKm = from >= 0 && to > from
            ? stops.slice(from + 1, to + 1).reduce((sum, stop) => sum + Math.max(0, Number(stop.distance_km) || 0), 0)
            : 0;
          const busMultiplier = isSleeperCombo(currentTrip.bus)
            ? (type.startsWith("non ac") ? 1.25 : 1.5)
            : (type.startsWith("ac") ? 1.5 : 1);
          const normalFare = distanceKm > 0 ? Math.max(10, Math.ceil(distanceKm * 2 / 10) * 10) : currentFare;
          const suggestedCategoryFare = distanceKm > 0
            ? Math.max(10, Math.ceil(normalFare * busMultiplier / 10) * 10)
            : currentFare;
          const adminAdjustment = suggestedCategoryFare > 0 ? currentFare / suggestedCategoryFare : 1;
          const rate = isSleeperCombo(currentTrip.bus)
            ? (type.startsWith("non ac") ? (isSleeperSeat(seatId, currentTrip.bus) ? 1.4 : 1.25) : (isSleeperSeat(seatId, currentTrip.bus) ? 1.75 : 1.5))
            : (type.startsWith("ac") ? 1.5 : 1);
          const raw = (distanceKm > 0 ? normalFare * rate * adminAdjustment : currentFare * multiplier) * (isNightService ? 1.1 : 1);
          return Math.max(10, Math.ceil(raw / 10) * 10);
        };
        const totalFareForSeats = (seatIds) => (seatIds || []).reduce((total, id) => total + seatFareForId(id), 0);
        const updateBookingTotal = () => {
          q("total").textContent = `Seats: ${seats.length} | Total: ${money(totalFareForSeats(seats))}`;
        };
        function addInfoFact(parent, labelText, valueText, className) {
          const fact = document.createElement("div");
          fact.className = className;
          const label = addText("span", labelText, fact);
          label.className = className + "-label";
          const value = addText("strong", valueText || "—", fact);
          value.className = className + "-value";
          parent.appendChild(fact);
        }
        function showStatusMessage(parent, message, cls) {
          parent.replaceChildren();
          const p = document.createElement("p");
          p.textContent = message;
          if (cls) p.className = cls;
          parent.appendChild(p);
        }
        function ensureStopControls() {
          let box = q("currentStopControls");
          if (box) return box;
          box = document.createElement("div");
          box.id = "currentStopControls";
          const bLabel = document.createElement("label");
          bLabel.textContent = "Boarding Stop";
          const b = document.createElement("select");
          b.id = "currentBoarding";
          b.required = true;
          const dLabel = document.createElement("label");
          dLabel.textContent = "Dropping Stop";
          const d = document.createElement("select");
          d.id = "currentDropping";
          d.required = true;
          box.append(bLabel, b, dLabel, d);
          q("busInfo").insertAdjacentElement("afterend", box);
          b.addEventListener("change", refreshFareAndSeats);
          d.addEventListener("change", refreshFareAndSeats);
          return box;
        }
        async function refreshFareAndSeats(seatsToRestore = []) {
          if (!Array.isArray(seatsToRestore)) seatsToRestore = [];
          if (!currentTrip) return;
          currentBoarding = q("currentBoarding").value;
          currentDropping = q("currentDropping").value;
          const bs = currentStops.find((x) => x.id === currentBoarding),
            ds = currentStops.find((x) => x.id === currentDropping);
          const fare = currentFares.find(
            (x) =>
              x.boarding_stop_id === currentBoarding &&
              x.dropping_stop_id === currentDropping,
          );
          if (!bs || !ds || bs.stop_order >= ds.stop_order || !fare) {
            currentFare = 0;
            q("total").textContent = "Fare is unavailable for this stop pair.";
            q("seatList").replaceChildren();
            return;
          }
          currentFare = Number(fare.fare);
          const occupied = new Set(
            currentBookedSegments
              .filter(
                (x) =>
                  Number(x.segment_order) >= Number(bs.stop_order) &&
                  Number(x.segment_order) < Number(ds.stop_order),
              )
              .map((x) => Number(x.seat_no)),
          );
          const list = q("seatList");
          list.replaceChildren();
          seats = [];
          const seatLayout=String(currentTrip.bus.seat_layout||"2x2").trim().toLowerCase();
          const seatsPerRow=seatLayout==="2x3"||seatLayout.endsWith(":2x3")?5:4;
          list.style.gridTemplateColumns=seatsPerRow===5
            ?"minmax(0,1fr) minmax(0,1fr) 24px minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)"
            :"minmax(0,1fr) minmax(0,1fr) 24px minmax(0,1fr) minmax(0,1fr)";
          for (let i = 1; i <= Number(currentTrip.bus.total_seats); i++) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "seat";
            btn.textContent = displaySeatLabel(i, currentTrip.bus);
            const seatFare = seatFareForId(i);
            const sleeperSeat = isSleeperSeat(i, currentTrip.bus);
            btn.title = (sleeperSeat ? "Sleeper berth" : "Seater seat") + " · ₹" + seatFare;
            if (sleeperSeat) btn.classList.add("sleeper-seat");
            if (occupied.has(i)) {
              btn.disabled = true;
              btn.title = "Already booked for an overlapping route segment";
            } else {
              if (seatsToRestore.includes(i)) {
                seats.push(i);
                btn.classList.add("selected");
              }
              btn.onclick = () => {
                if (seats.includes(i)) {
                  seats = seats.filter((x) => x !== i);
                  btn.classList.remove("selected");
                } else {
                  seats.push(i);
                  btn.classList.add("selected");
                }
                updateBookingTotal();
              };
            }
            list.appendChild(btn);
            if (i % seatsPerRow === 2) {
              const aisle = document.createElement("span");
              aisle.className = "seat-aisle";
              aisle.setAttribute("aria-hidden", "true");
              list.appendChild(aisle);
            }
          }
          updateBookingTotal();
        }
        // Replace current search with trip/date/route search.
        const stopSuggestionCache = new Map();
        const stopSuggestionList = q("stopSuggestions");
        const stopSuggestionTimers = new WeakMap();
        [q("from"), q("to")].forEach((field) => field.addEventListener("input", () => {
          const query = field.value.trim();
          clearTimeout(stopSuggestionTimers.get(field));
          if (query.length < 2) { stopSuggestionList.replaceChildren(); return; }
          const cached = stopSuggestionCache.get(query.toLowerCase());
          if (cached) {
            stopSuggestionList.replaceChildren(...cached.map((name) => {
              const option = document.createElement("option"); option.value = name; return option;
            }));
            return;
          }
          stopSuggestionTimers.set(field,setTimeout(async () => {
            try {
              const rows = await rpc("app_search_stop_names", { p_query: query, p_limit: 12 });
              const names = (Array.isArray(rows) ? rows : []).map((item) => typeof item === "string" ? item : item.stop_name).filter(Boolean);
              stopSuggestionCache.set(query.toLowerCase(), names);
              if (field.value.trim() !== query) return;
              stopSuggestionList.replaceChildren(...names.map((name) => {
                const option = document.createElement("option"); option.value = name; return option;
              }));
            } catch (_) { /* Suggestions can load again when the connection returns. */ }
          }, 220));
        }));

        q("searchForm").onsubmit = async function (e) {
          e.preventDefault();
          passengerSeatKey = "";
          reviewPeople = [];
          seats = [];
          currentTrip = null;
          currentBoarding = null;
          currentDropping = null;
          q("passengers").replaceChildren();
          q("results").hidden = true;
          const f = q("from").value.trim(),
            t = q("to").value.trim(),
            date = q("date").value;
          if (!f || !t || f.toLowerCase() === t.toLowerCase() || !date) {
            showBookingPopup("Enter a valid origin, destination, and journey date.", true);
            return;
          }
          if (date < today()) {
            q("date").value = "";
            q("journeyDateLabel").textContent = "Select your journey date";
            showBookingPopup("Bookings cannot be made for past dates. Choose today or a future date.", true);
            return;
          }
          from = f;
          to = t;
          journeyDate = date;
          const list = q("busList");
          list.replaceChildren();
          try {
            const [trips, searchOperators] = await Promise.all([
              rest(`/app_trips?select=id,route_id,bus_id,journey_date,status&journey_date=eq.${esc(date)}&status=eq.scheduled&order=created_at.asc`),
              rest("/app_operators?select=id,operator_name,active&active=eq.true&order=operator_name").catch(() => []),
            ]);
            const tripIds=trips.map((x)=>x.id).filter(Boolean),busIds=[...new Set(trips.map((x)=>x.bus_id).filter(Boolean))];
            const tripFilter=esc("("+tripIds.join(",")+")"),busFilter=esc("("+busIds.join(",")+")");
            const [busRows,allStops,allFares]=tripIds.length?await Promise.all([
              rest(`/app_buses?select=id,operator_id,bus_name,bus_number,bus_type,total_seats,seat_layout,active&id=in.${busFilter}&active=eq.true`),
              rest(`/app_trip_stops?select=id,trip_id,stop_order,stop_name,arrival_time,departure_time,distance_km&trip_id=in.${tripFilter}&order=trip_id.asc,stop_order.asc`),
              rest(`/app_trip_fares?select=trip_id,boarding_stop_id,dropping_stop_id,fare&trip_id=in.${tripFilter}`),
            ]):[[],[],[]];
            const cards = [];
            for (const trip of trips) {
              const b = busRows.find((x)=>String(x.id)===String(trip.bus_id));
              if (!b) continue;
              const stops=allStops.filter((x)=>String(x.trip_id)===String(trip.id)),fares=allFares.filter((x)=>String(x.trip_id)===String(trip.id));
              const bi = stops.findIndex(
                (x) => x.stop_name.trim().toLowerCase() === f.toLowerCase(),
              );
              const di = stops.findIndex(
                (x) => x.stop_name.trim().toLowerCase() === t.toLowerCase(),
              );
              if (bi < 0 || di < 0 || bi >= di) continue;
              const fare = fares.find(
                (x) =>
                  x.boarding_stop_id === stops[bi].id &&
                  x.dropping_stop_id === stops[di].id,
              );
              if (!fare) continue;
              const operatorName = searchOperators.find((operator) => String(operator.id) === String(b.operator_id))?.operator_name || "Operator details unavailable";
              cards.push({
                trip,
                bus: { ...b, operator_name: operatorName },
                stops,
                fares,
                fare: Number(fare.fare),
                boarding: stops[bi],
                dropping: stops[di],
              });
            }
            currentTrips = cards;
            if (!cards.length)
              showStatusMessage(
                list,
                "No scheduled buses were found for this date and route.",
              );
            for (const item of cards) {
              const card = document.createElement("div");
              card.className = "bus bus-result-card";
              const title = addText("h3", item.bus.bus_name, card);
              title.className = "bus-card-title";
              const facts = document.createElement("div");
              facts.className = "bus-card-facts";
              addInfoFact(facts, "Bus Operator", item.bus.operator_name, "bus-card-fact");
              addInfoFact(facts, "Bus Number", item.bus.bus_number || "Not provided", "bus-card-fact");
              addInfoFact(facts, "Bus Type", item.bus.bus_type || "Bus", "bus-card-fact");
              const layoutValue=String(item.bus.seat_layout||"2x2").toLowerCase();
              addInfoFact(facts, "Seat Layout", layoutValue==="2x3"||layoutValue.endsWith(":2x3")?"2 × 3 Seater":layoutValue==="2x2"?"2 × 2 Seater":layoutValue, "bus-card-fact");
              addInfoFact(facts, "Capacity", `${item.bus.total_seats || "—"} seats`, "bus-card-fact");
              card.appendChild(facts);
              const route = addText(
                "p",
                `${f} (${stopTime(item.boarding, "departure_time")}) → ${t} (${stopTime(item.dropping, "arrival_time")})`,
                card,
              );
              route.className = "bus-card-route";
              const tripDate = addText("p", `Journey date: ${date}`, card);
              tripDate.className = "bus-card-meta bus-card-date";
              const fare = addText("h3", money(item.fare) + " per seat", card);
              fare.className = "bus-card-fare";
              const btn = addText("button", "Select Seats", card);
              btn.type = "button";
              btn.className = "bus-card-select";
              btn.onclick = () => {
                if (!readDemoAuthSession()) {
                  const shouldLogin = confirm(
                    "Please log in or create a customer account to continue to seat selection. Continue to login?",
                  );
                  if (!shouldLogin) return;
                  pendingAuthTrip = { item, card };
                  openDemoAuth("seatPanel");
                  return;
                }
                openTrip(item, card);
              };
              list.appendChild(card);
            }
          } catch (err) {
            console.error(err);
            showStatusMessage(list, "Could not load trips: " + err.message);
          }
          q("results").hidden = false;
          q("searchPanel").hidden = true;
          q("pnrPanel").hidden = true;
          q("seatPanel").hidden = true;
          q("passengerPanel").hidden = true;
          q("reviewPanel").hidden = true;
          q("ticketPanel").hidden = true;
          recordAppNavigation("results", "bookTab");
          q("results").scrollIntoView({ behavior: "smooth" });
        };
        async function openTrip(item, card) {
          const restoreSeats =
            currentTrip?.trip?.id === item.trip.id &&
            currentBoarding === item.boarding.id &&
            currentDropping === item.dropping.id
              ? [...seats]
              : [];
          currentTrip = item;
          bus = {
            id: item.bus.id,
            name: item.bus.bus_name,
            type: item.bus.bus_type,
            totalSeats: item.bus.total_seats,
            fare: item.fare,
            departure: item.boarding.departure_time,
            arrival: item.dropping.arrival_time,
          };
          currentStops = item.stops;
          currentFares = item.fares;
          q("busInfo").replaceChildren();
          addInfoFact(q("busInfo"), "Bus Operator", item.bus.operator_name, "bus-identity-fact");
          addInfoFact(q("busInfo"), "Bus Name", item.bus.bus_name, "bus-identity-fact");
          addInfoFact(q("busInfo"), "Bus Number", item.bus.bus_number || "Not provided", "bus-identity-fact");
          addInfoFact(q("busInfo"), "Bus Type", item.bus.bus_type || "Bus", "bus-identity-fact");
          addInfoFact(q("busInfo"), "Journey Date", new Date(`${journeyDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }), "bus-identity-fact");
          const controls = ensureStopControls();
          const b = q("currentBoarding"),
            d = q("currentDropping");
          b.replaceChildren();
          d.replaceChildren();
          currentStops.forEach((st) => {
            const a = document.createElement("option");
            a.value = st.id;
            a.textContent =
              st.stop_name +
              " — " +
              (st.departure_time || st.arrival_time || "");
            b.appendChild(a);
            const z = document.createElement("option");
            z.value = st.id;
            z.textContent =
              st.stop_name +
              " — " +
              (st.arrival_time || st.departure_time || "");
            d.appendChild(z);
          });
          b.value = item.boarding.id;
          d.value = item.dropping.id;
          try {
            const response = await fetch(
              API + "/rpc/app_get_booked_segments",
              {
                method: "POST",
                headers,
                body: JSON.stringify({
                  p_trip_id: item.trip.id,
                }),
              },
            );

            const result = await response.json();

            if (!response.ok) {
              throw new Error(result.message || "Seat availability error");
            }

            currentBookedSegments = result.map((x) => ({
              seat_no: Number(x.seat_no),
              segment_order: Number(x.segment_order),
            }));

            await refreshFareAndSeats(restoreSeats);
          } catch (err) {
            showStatusMessage(
              q("seatList"),
              "Could not check seat availability: " + err.message,
            );
            return;
          }
          q("seatPanel").hidden = false;
          q("results").hidden = true;
          q("passengerPanel").hidden = true;
          q("reviewPanel").hidden = true;
          q("ticketPanel").hidden = true;
          q("results").insertAdjacentElement("afterend", q("seatPanel"));
          recordAppNavigation("seatPanel", "bookTab");
          q("seatPanel").scrollIntoView({ behavior: "smooth" });
        }
        q("resultsBackBtn").onclick = function () {
          navigateAppBack(() => { q("results").hidden = true;q("searchPanel").hidden = false;q("pnrPanel").hidden = false;q("searchPanel").scrollIntoView({ behavior: "smooth" }); }, "searchPanel");
        };
        q("seatBackBtn").onclick = function () {
          navigateAppBack(() => { q("seatPanel").hidden = true;q("results").hidden = false;q("results").scrollIntoView({ behavior: "smooth" }); }, "results");
        };
        q("passengerBackBtn").onclick = function () {
          navigateAppBack(() => {
            q("passengerPanel").hidden = true;
            q("seatPanel").hidden = false;
            q("seatPanel").scrollIntoView({ behavior: "smooth" });
          }, "seatPanel");
        };
        q("reviewBackBtn").onclick = function () {
          if (cashfreeCheckoutInProgress || razorpayCheckoutOpen || paymentVerificationInProgress) return;
          if (q("paymentStatus").dataset.state === "success") return;
          if (activePaymentOrder && !["failed", "cancelled"].includes(q("paymentStatus").dataset.state)) {
            showBookingPopup("Check this payment’s status before leaving the booking. A completed payment may still confirm the ticket.", true);
            verifyAndDisplayBookingPayment(activePaymentOrder.gateway, activePaymentOrder.orderId, activePaymentBooking).catch((error) => setPaymentStatus("error", "Could not verify payment status: " + error.message));
            return;
          }
          if (paymentSuccessTimer) { clearTimeout(paymentSuccessTimer); paymentSuccessTimer = null; }
          activePaymentBooking = null; activePaymentPayload = null; activePaymentOrder = null;
          sessionStorage.removeItem("bustrip_booking_payment_pending");
          sessionStorage.removeItem("bustrip_cashfree_pending");
          sessionStorage.removeItem("bookmyseat_cashfree_pending");
          navigateAppBack(() => { q("reviewPanel").hidden = true;q("passengerPanel").hidden = false;q("passengerPanel").scrollIntoView({ behavior: "smooth" }); }, "passengerPanel");
        };
        q("continueBtn").onclick = function () {
          if (!currentTrip || !seats.length) {
            showBookingPopup("Select a seat first.", true);
            return;
          }
          const bs = currentStops.find((x) => x.id === q("currentBoarding").value);
          const ds = currentStops.find((x) => x.id === q("currentDropping").value);
          if (!bs || !ds || bs.stop_order >= ds.stop_order || !currentFares.some((x) => x.boarding_stop_id === bs.id && x.dropping_stop_id === ds.id)) {
            showBookingPopup("Choose valid boarding and drop-off stops.", true);
            return;
          }
          currentBoarding = bs.id;
          currentDropping = ds.id;
          currentFare = Number(currentFares.find((x) => x.boarding_stop_id === bs.id && x.dropping_stop_id === ds.id).fare);
          const nextPassengerSeatKey = [...seats].sort((a, b) => a - b).join(",");
          if (passengerSeatKey !== nextPassengerSeatKey) {
            const previousPassengerData = new Map([...q("passengers").children].map((card) => {
              const seatNo = Number(card.dataset.seatId || card.querySelector("h3")?.textContent.match(/Seat (\d+)/)?.[1]);
              return [seatNo, {
                name: card.querySelector('[name="name"]')?.value || "",
                age: card.querySelector('[name="age"]')?.value || "",
                gender: card.querySelector('[name="gender"]')?.value || "",
              }];
            }));
            q("passengers").replaceChildren();
            [...seats].sort((a, b) => a - b).forEach((seat, i) => {
              const box = document.createElement("div");
              box.className = "passenger passenger-form-card";
              box.dataset.seatId = String(seat);
              addText("h3", `Passenger ${i + 1} — Seat No. ${displaySeatLabel(seat)}`, box);
              const appendField = (labelText, input, name) => {
                const field = document.createElement("div");
                field.className = "passenger-field" + (name === "name" ? " passenger-field-name" : "");
                const label = document.createElement("label");
                input.id = `passenger-${i + 1}-${name}`;
                label.htmlFor = input.id;
                label.textContent = labelText;
                field.append(label, input);
                box.appendChild(field);
              };
              const name = document.createElement("input");
              name.name = "name";
              name.type = "text";
              name.placeholder = "Enter full name";
              name.autocomplete = "name";
              name.maxLength = 100;
              name.required = true;
              appendField("Full Name", name, "name");
              const age = document.createElement("input");
              age.name = "age";
              age.type = "number";
              age.min = 1;
              age.max = 120;
              age.step = 1;
              age.placeholder = "Enter age";
              age.required = true;
              appendField("Age", age, "age");
              const genderField = document.createElement("div");
              genderField.className = "passenger-gender";
              const genderLabel = document.createElement("span");
              genderLabel.className = "passenger-gender-label";
              genderLabel.textContent = "Gender";
              genderField.appendChild(genderLabel);
              const genderOptions = document.createElement("div");
              genderOptions.className = "passenger-gender-options";
              const genderValue = document.createElement("input");
              genderValue.type = "hidden";
              genderValue.name = "gender";
              genderField.append(genderOptions, genderValue);
              [["male", "♂", "Male"], ["female", "♀", "Female"], ["other", "⚧", "Other"]].forEach(([value, icon, label]) => {
                const option = document.createElement("button");
                option.type = "button";
                option.className = "passenger-gender-option";
                option.dataset.gender = value;
                option.setAttribute("aria-pressed", "false");
                const glyph = document.createElement("span");
                glyph.className = "gender-icon";
                glyph.setAttribute("aria-hidden", "true");
                glyph.textContent = icon;
                option.append(glyph, document.createTextNode(label));
                option.addEventListener("click", () => {
                  genderValue.value = value;
                  genderOptions.querySelectorAll("button").forEach((button) => {
                    const active = button === option;
                    button.classList.toggle("selected", active);
                    button.setAttribute("aria-pressed", active ? "true" : "false");
                  });
                });
                genderOptions.appendChild(option);
              });
              box.appendChild(genderField);
              const previous = previousPassengerData.get(seat);
              if (previous) {
                name.value = previous.name;
                age.value = previous.age;
                if (previous.gender) genderOptions.querySelectorAll("button").forEach((button) => {
                  const selected = button.dataset.gender === previous.gender.toLowerCase();
                  button.classList.toggle("selected", selected);
                  button.setAttribute("aria-pressed", selected ? "true" : "false");
                  if (selected) genderValue.value = previous.gender.toLowerCase();
                });
              }
              q("passengers").appendChild(box);
            });
            passengerSeatKey = nextPassengerSeatKey;
          }
          q("results").hidden = true;
          q("seatPanel").hidden = true;
          q("reviewPanel").hidden = true;
          q("passengerPanel").hidden = false;
          recordAppNavigation("passengerPanel", "bookTab");
          q("passengerPanel").scrollIntoView({ behavior: "smooth" });
        };
        q("passengerForm").onsubmit = async function (e) {
          e.preventDefault();
          if (!readDemoAuthSession()) {
            showBookingPopup("Customer login is required to book.", true);
            openDemoAuth();
            return;
          }
          if (!currentTrip || !seats.length) return;
          const people = [...q("passengers").children].map((box) => ({
            name: box.querySelector('[name="name"]').value.trim(),
            age: Number(box.querySelector('[name="age"]').value),
            gender: box.querySelector('[name="gender"]').value,
          }));
          if (people.some((p) => !p.name || !Number.isInteger(p.age) || p.age < 1 || p.age > 120 || !["male", "female", "other"].includes(p.gender))) {
            showBookingPopup("Check the passenger details.", true);
            return;
          }
          reviewFare = totalFareForSeats(seats);
          reviewPeople = people;
          const boarding = currentStops.find((x) => x.id === currentBoarding);
          const dropping = currentStops.find((x) => x.id === currentDropping);
          const routeSummary = q("reviewRouteSummary");
          routeSummary.replaceChildren();
          const addRouteItem = (labelText, valueText) => {
            const item = document.createElement("span");
            item.className = "review-route-item";
            const label = addText("span", labelText, item);
            label.className = "review-route-label";
            const value = addText("span", valueText, item);
            value.className = "review-route-value";
            routeSummary.appendChild(item);
          };
          addRouteItem("Journey Date", new Date(`${journeyDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }));
          addRouteItem("Route", `${boarding.stop_name} (${stopTime(boarding, "departure_time")}) → ${dropping.stop_name} (${stopTime(dropping, "arrival_time")})`);
          const details = q("reviewDetails");
          details.replaceChildren();
          const addReviewDetail = (label, value) => {
            const card = document.createElement("div");
            card.className = "review-detail";
            const title = addText("span", label, card);
            title.className = "review-detail-label";
            const content = addText("span", value, card);
            content.className = "review-detail-value";
            details.appendChild(card);
          };
          addReviewDetail("Bus Operator", currentTrip.bus.operator_name || "Operator details unavailable");
          addReviewDetail("Bus Name", currentTrip.bus.bus_name || "—");
          addReviewDetail("Bus Number", currentTrip.bus.bus_number || "Not provided");
          addReviewDetail("Bus Type", currentTrip.bus.bus_type || "Bus");
          addReviewDetail("Seat No.", [...seats].sort((a, b) => a - b).map((seat) => displaySeatLabel(seat)).join(", "));
          addReviewDetail("Passengers", people.map((person, i) => `${i + 1}. ${person.name} · Age ${person.age} · ${person.gender[0].toUpperCase() + person.gender.slice(1)}`).join("; "));
          addReviewDetail("Total Fare", money(reviewFare));
          const paymentGateway = document.querySelector('input[name="bookingPaymentGateway"]:checked')?.value || "cashfree";
          addReviewDetail("Payment Method", paymentGateway === "razorpay" ? "Razorpay Checkout" : "Cashfree Checkout");
          q("passengerPanel").hidden = true;
          q("reviewPanel").hidden = false;
          recordAppNavigation("reviewPanel", "bookTab");
          q("reviewPanel").scrollIntoView({ behavior: "smooth" });
        };
        q("reviewForm").onsubmit = async function (e) {
          e.preventDefault();
          if (!readDemoAuthSession()) {
            showBookingPopup("Customer login is required to book.", true);
            openDemoAuth();
            return;
          }
          if (!currentTrip || !seats.length || !reviewPeople.length) return;
          const submit = q("confirmBookingBtn");
          submit.disabled = true;
          submit.textContent = "Preparing secure checkout…";
          try {
            const sortedSeats = [...seats].sort((a, b) => a - b);
            const selectedPaymentMethod = selectedBookingGateway();
            const selectedBoarding = currentStops.find((x) => x.id === currentBoarding);
            const selectedDropping = currentStops.find((x) => x.id === currentDropping);
            const confirmedFare = totalFareForSeats(sortedSeats);
            const booking = {
              id: "",
              bus: currentTrip.bus.bus_name,
              busType: currentTrip.bus.bus_type || "—",
              busNumber: currentTrip.bus.bus_number || "—",
              operatorName: currentTrip.bus.operator_name || "—",
              busId: currentTrip.bus.id,
              tripId: currentTrip.trip.id,
              from: selectedBoarding.stop_name,
              to: selectedDropping.stop_name,
              date: journeyDate,
              seats: sortedSeats,
              seatLabels: sortedSeats.map((seat) => displaySeatLabel(seat)),
              people: reviewPeople.map((person, i) => ({
                ...person,
                seat_no: sortedSeats[i],
                seat_label: displaySeatLabel(sortedSeats[i]),
                seat_fare: seatFareForId(sortedSeats[i]),
              })),
              total: confirmedFare,
              paymentMethod: selectedPaymentMethod,
              paymentStatus: "pending",
              status: "pending",
              createdAt: new Date().toISOString(),
              departureTime: selectedBoarding.departure_time || "—",
              boardingTime: selectedBoarding.departure_time || "—",
              droppingTime: selectedDropping.arrival_time || "—",
            };
            const bookingPayload = {
              p_trip_id: currentTrip.trip.id,
              p_boarding_stop_id: currentBoarding,
              p_dropping_stop_id: currentDropping,
              p_seats: sortedSeats,
              p_customer_name: reviewPeople[0].name,
              p_customer_phone: readDemoAuthSession()?.user?.user_metadata?.mobile || readDemoAuthSession()?.user?.user_metadata?.phone || "",
              p_passenger_details: reviewPeople.map((p, i) => ({
                seat_no: sortedSeats[i],
                seat_label: displaySeatLabel(sortedSeats[i]),
                seat_fare: seatFareForId(sortedSeats[i]),
                name: p.name,
                age: p.age,
                gender: p.gender,
              })),
              p_payment_method: selectedPaymentMethod,
              p_customer_email: readDemoAuthSession()?.email || null,
            };
            activePaymentBooking = booking;
            activePaymentPayload = bookingPayload;
            activePaymentOrder = null;
            renderPaymentSummary(booking);
            await startWebBookingCheckout();
          } catch (err) {
            sessionStorage.removeItem("bustrip_cashfree_pending"); sessionStorage.removeItem("bookmyseat_cashfree_pending");
            showBookingPopup("Booking failed: " + err.message + ". Please review the trip and try again.", true);
          } finally {
            if (q("paymentStatus").dataset.state !== "success") {
              submit.disabled = false;
              submit.textContent = activePaymentOrder ? "Retry secure payment" : "Continue to secure payment";
            }
          }
        };
        // Limited-information PNR lookup as defined by the current RPC.
        q("pnrForm").onsubmit = async function (e) {
          e.preventDefault();
          const pnr = q("lookupPnr").value.trim(),
            out = q("pnrResult");
          const submit = q("pnrForm").querySelector('button[type="submit"]');
          const originalText = submit.textContent;
          submit.disabled = true;
          submit.textContent = "Searching…";
          showStatusMessage(out, "Looking up your booking…", "pnr-empty-state");
          try {
            const data = await rpc("app_lookup_booking", { p_pnr: pnr });
            const x = Array.isArray(data) ? data[0] : data;
            if (!x || !x.booking_pnr) {
              showStatusMessage(out, "No booking was found for this PNR.", "pnr-empty-state");
              return;
            }
            const card = document.createElement("div");
            card.className = "pnr-result-card";
            const heading = document.createElement("div");
            heading.className = "pnr-result-heading";
            addText("h3", "Booking Details", heading);
            const bookingDisplayStatus = statusOf({status:x.booking_status || "confirmed",journey_date:x.journey_date});
            const status = addText("span", bookingDisplayStatus.toUpperCase(), heading, "pnr-status-badge");
            const isCancelled = bookingDisplayStatus === "cancelled";
            if (isCancelled) status.classList.add("cancelled");
            if (bookingDisplayStatus === "completed") status.classList.add("completed");
            if (bookingDisplayStatus === "pending") status.classList.add("pending");
            card.appendChild(heading);
            const reference = document.createElement("div");
            reference.className = "pnr-result-reference";
            const pnrBlock = document.createElement("div");
            pnrBlock.className = "pnr-reference-block";
            addText("span", "Booking PNR", pnrBlock, "pnr-reference-label");
            addText("strong", x.booking_pnr, pnrBlock, "pnr-reference-value");
            reference.appendChild(pnrBlock);
            const dateBlock = document.createElement("div");
            dateBlock.className = "pnr-reference-block pnr-date-block";
            addText("span", "Journey Date", dateBlock, "pnr-reference-label");
            const journeyDateText = x.journey_date
              ? new Date(`${x.journey_date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
              : "—";
            addText("strong", journeyDateText, dateBlock, "pnr-reference-value");
            reference.appendChild(dateBlock);
            card.appendChild(reference);
            const route = document.createElement("div");
            route.className = "pnr-route-card";
            const boarding = document.createElement("div");
            boarding.className = "pnr-route-stop";
            addText("span", "Boarding", boarding, "pnr-route-label");
            addText("strong", x.boarding_name || "—", boarding, "pnr-route-name");
            addText("span", x.boarding_time || "Time unavailable", boarding, "pnr-route-time");
            const routeArrow = addText("span", "→", route, "pnr-route-arrow");
            routeArrow.setAttribute("aria-hidden", "true");
            const dropping = document.createElement("div");
            dropping.className = "pnr-route-stop";
            addText("span", "Dropping", dropping, "pnr-route-label");
            addText("strong", x.dropping_name || "—", dropping, "pnr-route-name");
            addText("span", x.dropping_time || "Time unavailable", dropping, "pnr-route-time");
            route.prepend(boarding);
            route.appendChild(dropping);
            card.appendChild(route);
            const grid = document.createElement("div");
            grid.className = "pnr-result-grid";
            const pnrDetails = [
              ["Bus Name", x.bus_name],
              ["Bus Number", x.bus_number],
              ["Bus Type", x.bus_type],
              ["Seat No.", seatLabelsForBooking(x).join(", ")],
              ["Total Fare", money(x.total_fare)],
              [
                "Booked At",
                x.booked_at
                  ? new Date(x.booked_at).toLocaleString("en-IN")
                  : "—",
              ],
            ];
            if (isCancelled) {
              pnrDetails.push([
                "Cancelled On",
                cancellationDateTimeLabel(x.cancelled_at || x.cancelledAt),
              ]);
            }
            pnrDetails.forEach(([k, v]) => {
              const item = document.createElement("div");
              item.className = "pnr-result-item";
              addText("span", k, item, "pnr-result-label");
              addText("strong", v || "—", item, "pnr-result-value");
              grid.appendChild(item);
            });
            card.appendChild(grid);
            out.replaceChildren(card);
          } catch (err) {
            showStatusMessage(out, "Could not look up the PNR: " + err.message, "pnr-empty-state");
          } finally {
            submit.disabled = false;
            submit.textContent = originalText;
          }
        };
        function setPaymentStatus(state, message) {
          const status = q("paymentStatus");
          status.dataset.state = state;
          status.textContent = message;
        }
        function renderPaymentSummary(booking) {
          if (paymentSuccessTimer) { clearTimeout(paymentSuccessTimer); paymentSuccessTimer = null; }
          const details = q("reviewDetails");
          details.replaceChildren();
          const addDetail = (label, value) => {
            const card = document.createElement("div");
            card.className = "review-detail";
            addText("span", label, card, "review-detail-label");
            addText("span", value || "—", card, "review-detail-value");
            details.appendChild(card);
          };
          addDetail("Bus Operator", booking.operatorName);
          addDetail("Bus", booking.bus + " · " + booking.busNumber);
          addDetail("Bus Type", booking.busType);
          addDetail("Journey", booking.from + " → " + booking.to);
          addDetail("Journey Date", booking.date);
          addDetail("Seats", (booking.seatLabels || booking.seats || []).join(", "));
          addDetail("Passengers", (booking.people || []).map((person) => person.name + " · " + person.age + " · " + person.gender).join("; "));
          addDetail("Total Fare", money(booking.total));
          const gateway = activePaymentOrder?.gateway || selectedBookingGateway();
          addDetail("Payment Method", gateway === "razorpay" ? "Razorpay Checkout" : "Cashfree Checkout");
          if (activePaymentOrder?.orderId) {
            const orderId = activePaymentOrder.orderId;
            const compactOrderId = orderId.length > 22 ? `${orderId.slice(0, 10)}…${orderId.slice(-6)}` : orderId;
            addDetail("Order ID", compactOrderId);
            const orderValue = details.lastElementChild?.querySelector(".review-detail-value");
            if (orderValue) { orderValue.title = orderId; orderValue.setAttribute("aria-label", `Full payment order ID: ${orderId}`); }
          }
          updateBookingGatewayControls(Boolean(activePaymentOrder));
          q("confirmBookingBtn").disabled = false;
          q("confirmBookingBtn").textContent = activePaymentOrder ? "Retry secure payment" : "Continue to secure payment";
          setPaymentStatus("ready", "Payment is ready. Continue to the selected provider’s secure checkout.");
        }
        function selectedBookingGateway() { return document.querySelector('input[name="bookingPaymentGateway"]:checked')?.value === "razorpay" ? "razorpay" : "cashfree"; }
        function updateBookingGatewayControls(locked = Boolean(activePaymentOrder)) {
          const gateway = activePaymentOrder?.gateway || selectedBookingGateway();
          document.querySelectorAll('input[name="bookingPaymentGateway"]').forEach((input) => {
            input.disabled = locked;
            input.checked = input.value === gateway;
          });
          const label = gateway === "razorpay" ? "Razorpay · UPI, cards and supported methods" : "Cashfree · UPI and supported methods";
          q("selectedPaymentLabel").textContent = label;
        }
        document.querySelectorAll('input[name="bookingPaymentGateway"]').forEach((input) => input.addEventListener("change", () => {
          if (activePaymentOrder) return updateBookingGatewayControls(true);
          updateBookingGatewayControls(false);
          if (activePaymentBooking) activePaymentBooking.paymentMethod = selectedBookingGateway();
          const method = q("reviewDetails")?.querySelector(".review-detail:last-child .review-detail-value");
          if (method) method.textContent = selectedBookingGateway() === "razorpay" ? "Razorpay Checkout" : "Cashfree Checkout";
          q("confirmBookingBtn").textContent = "Continue to secure payment";
        }));
        async function loadOwnedBookingTicket(pnr) {
          const auth = await freshBookingAuthSession();
          if (!auth?.access_token || !auth?.userId || !pnr) throw new Error("Sign in to view the verified ticket.");
          const select = "id,pnr,trip_id,customer_user_id,customer_name,customer_phone,customer_email,boarding_name_snapshot,dropping_name_snapshot,seats,fare,status,payment_method,payment_status,passenger_details,created_at,cancelled_at";
          const rows = await rest(`/app_bookings?select=${select}&pnr=eq.${esc(pnr)}&customer_user_id=eq.${esc(auth.userId)}&limit=1`, auth.access_token);
          if (!Array.isArray(rows) || !rows.length) throw new Error("The verified ticket is not available in this account yet.");
          let details = {};
          try {
            const found = await rpc("app_lookup_booking", { p_pnr: pnr });
            details = Array.isArray(found) ? (found[0] || {}) : (found || {});
          } catch (_) {}
          return adminBookingToTicket(rows[0], details);
        }
        function openVerifiedTicket(booking) {
          if (paymentSuccessTimer) clearTimeout(paymentSuccessTimer);
          paymentSuccessTimer = setTimeout(() => {
            paymentSuccessTimer = null;
            if (q("reviewPanel").hidden || q("paymentStatus").dataset.state !== "success") return;
            sessionStorage.removeItem("bustrip_booking_payment_pending");
            sessionStorage.removeItem("bustrip_cashfree_pending");
            sessionStorage.removeItem("bookmyseat_cashfree_pending");
            renderTicket(booking);
            q("ticketPanel").dataset.newBookingConfirmation = "true";
            ["searchPanel", "results", "seatPanel", "passengerPanel", "reviewPanel", "authPanel"].forEach((id) => { if (q(id)) q(id).hidden = true; });
            q("ticketPanel").hidden = false;
            replaceAppNavigation("searchPanel", "bookTab");
            recordAppNavigation("ticketPanel", "bookTab");
            q("ticketPanel").scrollIntoView({ behavior: "smooth" });
            seats = [];
            reviewPeople = [];
          }, 1800);
        }
        async function startWebBookingCheckout() {
          const button = q("confirmBookingBtn");
          if (!activePaymentBooking || paymentVerificationInProgress || cashfreeCheckoutInProgress || razorpayCheckoutOpen) return;
          if (!activePaymentPayload && activePaymentOrder) { await verifyAndDisplayBookingPayment(activePaymentOrder.gateway, activePaymentOrder.orderId, activePaymentBooking); return; }
          if (!activePaymentPayload) return;
          const gateway = activePaymentOrder?.gateway || selectedBookingGateway();
          cashfreeCheckoutInProgress = true;
          button.disabled = true;
          button.textContent = activePaymentOrder ? "Opening secure checkout…" : "Preparing checkout…";
          setPaymentStatus("pending", `Connecting to ${gateway === "razorpay" ? "Razorpay" : "Cashfree"} secure checkout…`);
          try {
            if (gateway === "cashfree") {
              await ensureCashfreeSdk();
              if (!activePaymentOrder) {
                const order = await bookingPaymentFunction("cashfree-create-order", { ...activePaymentPayload, client_platform: "web" });
                if (!order.order_id || !order.payment_session_id) throw new Error("Cashfree did not return a payment session.");
                const amount = Number(order.amount ?? order.order_amount);
                if (!Number.isFinite(amount) || Math.abs(amount - Number(activePaymentBooking.total)) > 0.01) throw new Error("Cashfree order amount does not match the server-calculated fare.");
                if (!["sandbox", "production"].includes(String(order.mode || "").toLowerCase())) throw new Error("Cashfree environment is not configured on the server.");
                activePaymentOrder = { gateway, orderId: order.order_id, paymentSessionId: order.payment_session_id, mode: String(order.mode).toLowerCase(), amount };
              }
              updateBookingGatewayControls(true);
              sessionStorage.setItem("bustrip_booking_payment_pending", JSON.stringify({ gateway, orderId: activePaymentOrder.orderId }));
              renderPaymentSummary(activePaymentBooking);
              setPaymentStatus("pending", "Opening Cashfree secure checkout…");
              button.disabled = true;
              button.textContent = "Opening secure checkout…";
              const cashfree = window.Cashfree({ mode: activePaymentOrder.mode });
              const result = await cashfree.checkout({ paymentSessionId: activePaymentOrder.paymentSessionId, redirectTarget: "_modal" });
              if (result?.redirect) return;
              await verifyAndDisplayBookingPayment("cashfree", activePaymentOrder.orderId, activePaymentBooking);
            } else {
              const Razorpay = await ensureRazorpaySdk();
              if (!activePaymentOrder) {
                const order = await bookingPaymentFunction("razorpay-create-order", activePaymentPayload);
                const expectedPaise = Math.round(Number(activePaymentBooking.total) * 100);
                if (!order.order_id || !/^order_[A-Za-z0-9]+$/.test(order.order_id) || !order.key_id || Number(order.amount) !== expectedPaise || String(order.currency || "INR") !== "INR") throw new Error("Razorpay order does not match the server-calculated fare.");
                activePaymentOrder = { gateway, orderId: order.order_id, amountPaise: Number(order.amount), currency: "INR", keyId: order.key_id };
              }
              updateBookingGatewayControls(true);
              sessionStorage.setItem("bustrip_booking_payment_pending", JSON.stringify({ gateway, orderId: activePaymentOrder.orderId }));
              renderPaymentSummary(activePaymentBooking);
              setPaymentStatus("pending", "Opening Razorpay secure checkout…");
              button.disabled = true;
              button.textContent = "Complete payment in Razorpay…";
              const checkout = new Razorpay({
                key: activePaymentOrder.keyId,
                amount: activePaymentOrder.amountPaise,
                currency: activePaymentOrder.currency,
                name: "BusTrip",
                description: "Bus ticket booking",
                order_id: activePaymentOrder.orderId,
                prefill: { name: readDemoAuthSession()?.user?.user_metadata?.full_name || "", email: readDemoAuthSession()?.email || "", contact: readDemoAuthSession()?.user?.user_metadata?.mobile || "" },
                notes: { booking_order: activePaymentOrder.orderId },
                modal: { ondismiss: () => { razorpayCheckoutOpen = false; verifyAndDisplayBookingPayment("razorpay", activePaymentOrder.orderId, activePaymentBooking).catch((error) => setPaymentStatus("error", "Could not verify payment status: " + error.message)); } },
                handler: (response) => {
                  razorpayCheckoutOpen = false;
                  verifyAndDisplayBookingPayment("razorpay", activePaymentOrder.orderId, activePaymentBooking, response).catch((error) => setPaymentStatus("error", "Could not verify payment: " + error.message));
                },
              });
              checkout.on("payment.failed", () => {
                razorpayCheckoutOpen = false;
                verifyAndDisplayBookingPayment("razorpay", activePaymentOrder.orderId, activePaymentBooking).catch((error) => setPaymentStatus("error", "Could not verify payment status: " + error.message));
              });
              razorpayCheckoutOpen = true;
              checkout.open();
              return;
            }
          } catch (error) {
            setPaymentStatus("error", "Checkout could not be completed: " + error.message + ". You can retry or check payment status.");
          } finally {
            cashfreeCheckoutInProgress = false;
            if (!razorpayCheckoutOpen && q("reviewPanel") && !q("reviewPanel").hidden && q("paymentStatus").dataset.state !== "success") {
              button.disabled = false;
              button.textContent = activePaymentOrder ? "Retry secure payment" : "Continue to secure payment";
            }
          }
        }
        async function verifyAndDisplayBookingPayment(gateway, orderId, booking, callback = {}) {
          if (paymentVerificationInProgress) return false;
          if (!orderId || !(await freshBookingAuthSession())?.access_token) throw new Error("Sign in again to verify this payment.");
          paymentVerificationInProgress = true;
          setPaymentStatus("pending", `Verifying payment securely with ${gateway === "razorpay" ? "Razorpay" : "Cashfree"}…`);
          q("confirmBookingBtn").disabled = true;
          q("confirmBookingBtn").textContent = "Verifying payment…";
          try {
            for (let attempt = 0; attempt < 5; attempt++) {
              const result = gateway === "razorpay"
                ? await bookingPaymentFunction("razorpay-verify-payment", { order_id: orderId, razorpay_payment_id: callback.razorpay_payment_id, razorpay_signature: callback.razorpay_signature })
                : await bookingPaymentFunction("cashfree-verify-payment", { order_id: orderId });
              const state = String(result.status || "UNKNOWN").toUpperCase();
              if (state === "SUCCESS" && result.booking_pnr) {
                let verifiedTicket = null;
                try { verifiedTicket = await loadOwnedBookingTicket(result.booking_pnr); } catch (_) {}
                if (!verifiedTicket) {
                  setPaymentStatus("pending", "Payment is verified. Your ticket is being finalized; check My Trips shortly.");
                  q("confirmBookingBtn").disabled = false;
                  q("confirmBookingBtn").textContent = "Check payment status";
                  return false;
                }
                setPaymentStatus("success", "Payment verified. Ticket confirmed · PNR " + verifiedTicket.id + ". Opening your ticket…");
                q("confirmBookingBtn").disabled = true;
                q("confirmBookingBtn").textContent = "Payment successful";
                openVerifiedTicket(verifiedTicket);
                return true;
              }
              if (["FAILED", "CANCELLED"].includes(state)) {
                setPaymentStatus(state.toLowerCase(), state === "CANCELLED" ? "Payment was cancelled. No ticket is confirmed." : "Payment failed. No ticket is confirmed.");
                q("confirmBookingBtn").disabled = false;
                q("confirmBookingBtn").textContent = "Retry secure payment";
                return false;
              }
              if (attempt < 4) await new Promise((resolve) => setTimeout(resolve, 1500));
            }
            setPaymentStatus("pending", "Payment is pending or still processing. No ticket is confirmed until the provider verifies it.");
            q("confirmBookingBtn").disabled = false;
            q("confirmBookingBtn").textContent = "Check payment status";
            return false;
          } catch {
            setPaymentStatus("error", "Could not confirm the payment state. Check My Trips before retrying so you do not pay twice.");
            q("confirmBookingBtn").disabled = false;
            q("confirmBookingBtn").textContent = "Check payment status";
            return false;
          } finally {
            paymentVerificationInProgress = false;
          }
        }
        async function restoreBookingPayment() {
          const url = new URL(window.location.href);
          const returnedOrderId = url.searchParams.get("cashfree_order_id") || url.searchParams.get("order_id");
          let pending = null;
          try { pending = JSON.parse(sessionStorage.getItem("bustrip_booking_payment_pending") || "null"); } catch (_) {}
          if (!pending) {
            try {
              const legacy = JSON.parse(sessionStorage.getItem("bustrip_cashfree_pending") || sessionStorage.getItem("bookmyseat_cashfree_pending") || "null");
              if (legacy?.orderId) pending = { gateway: "cashfree", orderId: legacy.orderId };
            } catch (_) {}
          }
          sessionStorage.removeItem("bustrip_cashfree_pending");
          sessionStorage.removeItem("bookmyseat_cashfree_pending");
          const orderId = returnedOrderId || pending?.orderId;
          const gateway = returnedOrderId ? "cashfree" : pending?.gateway;
          if (!orderId || !["cashfree", "razorpay"].includes(gateway)) return;
          if ((gateway === "cashfree" && !/^BT_[a-f0-9]{32}$/.test(orderId)) || (gateway === "razorpay" && !/^order_[A-Za-z0-9]+$/.test(orderId))) {
            sessionStorage.removeItem("bustrip_booking_payment_pending");
            showBookingPopup("The saved payment reference is invalid. Sign in and check My Trips for the latest status.", true);
            return;
          }
          sessionStorage.setItem("bustrip_booking_payment_pending", JSON.stringify({ gateway, orderId }));
          if (returnedOrderId) {
            url.searchParams.delete("cashfree_order_id");
            url.searchParams.delete("order_id");
            history.replaceState(history.state || {}, "", url.pathname + url.search + url.hash);
          }
          if (!(await freshBookingAuthSession())) {
            showBookingPopup("Sign in to check your payment status.", true);
            return;
          }
          activePaymentBooking = { id: "", operatorName: "", bus: "Bus", busNumber: "", busType: "", from: "", to: "", date: "", seats: [], seatLabels: [], people: [], total: 0, paymentMethod: gateway, paymentStatus: "pending", status: "pending" };
          activePaymentPayload = null;
          activePaymentOrder = { gateway, orderId };
          document.querySelector(`input[name="bookingPaymentGateway"][value="${gateway}"]`).checked = true;
          updateBookingGatewayControls(true);
          q("reviewPanel").hidden = false;
          replaceAppNavigation("reviewPanel", "bookTab");
          setPaymentStatus("pending", "Checking the provider-verified payment and booking status…");
          q("confirmBookingBtn").disabled = true;
          await verifyAndDisplayBookingPayment(gateway, orderId, activePaymentBooking);
        }
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", updateBookingGatewayControls, { once: true }); else updateBookingGatewayControls();
        restoreBookingPayment();
        window.addEventListener(
          "apniBus:customer-authenticated-for-booking",
          async (event) => {
            if (sessionStorage.getItem("bustrip_booking_payment_pending")) {
              await restoreBookingPayment();
              return;
            }
            const resumePanel = event.detail?.panel;
            if (
              !["results", "seatPanel", "passengerPanel", "reviewPanel"].includes(
                resumePanel,
              )
            )
              return;
            saveActiveTab("bookTab");
            if (resumePanel === "seatPanel" && pendingAuthTrip) {
              q("authPanel").hidden = true;
              const pending = pendingAuthTrip;
              pendingAuthTrip = null;
              await openTrip(pending.item, pending.card);
              return;
            }
            [
              "searchPanel",
              "results",
              "seatPanel",
              "passengerPanel",
              "reviewPanel",
              "ticketPanel",
              "pnrPanel",
              "dashboardPanel",
              "adminPanel",
              "adminLoginPanel",
              "authPanel",
            ].forEach((id) => {
              const panel = q(id);
              if (panel) panel.hidden = true;
            });
            const panel = q(resumePanel);
            panel.hidden = false;
            panel.scrollIntoView({ behavior: "smooth", block: "start" });
          },
        );
      })();
