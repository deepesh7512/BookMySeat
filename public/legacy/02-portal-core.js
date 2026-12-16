const $ = (id) => document.getElementById(id);
      // Supabase setup: paste your Project URL and Publishable key below.
      // Never use a service_role/secret key in this public website.
      const SUPABASE_URL = "https://yqqkikkeimqykxkkssov.supabase.co";
      const SUPABASE_PUBLISHABLE_KEY =
        "sb_publishable_Wm0B7iOpePwoLQYuxQax1w_aVf27V_0";
      const isSupabaseConfigured =
        SUPABASE_URL.startsWith("https://") &&
        !SUPABASE_URL.includes("PASTE_YOUR_") &&
        SUPABASE_PUBLISHABLE_KEY.length > 20 &&
        !SUPABASE_PUBLISHABLE_KEY.includes("PASTE_YOUR_");
      let busesLoading = isSupabaseConfigured;
      const CUSTOMER_SESSION_KEY = "apniBus_customer_auth_session";
      const BOOKING_AUTH_RETURN_KEY = "apniBus_booking_auth_return_panel";
      function readDemoAuthSession() {
        try {
          const session = JSON.parse(
            localStorage.getItem(CUSTOMER_SESSION_KEY) || "null",
          );
          if (
            !session ||
            !session.access_token ||
            !session.user?.id ||
            !session.user?.email
          )
            return null;
          return {
            ...session,
            email: session.user.email,
            userId: session.user.id,
          };
        } catch {
          return null;
        }
      }
      function getCustomerAccessToken() {
        return readDemoAuthSession()?.access_token || "";
      }
      function customerAuthHeaders() {
        return {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization:
            "Bearer " + (getCustomerAccessToken() || SUPABASE_PUBLISHABLE_KEY),
          "Content-Type": "application/json",
        };
      }
      // Open the customer login panel directly. Do not simulate a tab click here:
      // the saved tab is restored before the auth click-listeners are initialized.
      function openDemoAuth(resumePanelOverride) {
        const resumePanel = resumePanelOverride || [
          "reviewPanel",
          "passengerPanel",
          "seatPanel",
          "results",
        ].find((id) => $(id) && !$(id).hidden);
        try {
          if (resumePanel)
            sessionStorage.setItem(BOOKING_AUTH_RETURN_KEY, resumePanel);
          else sessionStorage.removeItem(BOOKING_AUTH_RETURN_KEY);
        } catch (_) {}
        [
          "searchPanel",
          "results",
          "seatPanel",
          "passengerPanel",
          "reviewPanel",
          "paymentPanel",
          "ticketPanel",
          "pnrPanel",
          "dashboardPanel",
          "adminPanel",
          "adminLoginPanel",
        ].forEach((id) => {
          const panel = $(id);
          if (panel) panel.hidden = true;
        });
        const panel = $("authPanel");
        if (panel) panel.hidden = false;
      }
      const defaultBuses = [
        {
          id: 1,
          name: "Demo Express",
          type: "AC Seater",
          from: "Shahdol",
          to: "Rewa",
          departure: "08:00",
          arrival: "12:00",
          fare: 499,
        },
        {
          id: 2,
          name: "Demo Sleeper",
          type: "AC Sleeper",
          from: "Shahdol",
          to: "Rewa",
          departure: "22:00",
          arrival: "05:00",
          fare: 799,
        },
        {
          id: 3,
          name: "City Travels",
          type: "Non-AC Seater",
          from: "Shahdol",
          to: "Rewa",
          departure: "14:00",
          arrival: "19:00",
          fare: 349,
        },
      ];
      function read(key, fallback) {
        try {
          const data = localStorage.getItem(key);
          return data ? JSON.parse(data) : fallback;
        } catch {
          return fallback;
        }
      }
      let buses = read("apniBus_buses", defaultBuses);
      let bookings = read("apniBus_bookings", []);
      async function supabaseRpc(functionName, payload) {
        if (!isSupabaseConfigured)
          throw new Error("Supabase settings missing.");
        const response = await fetch(
          SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/" + functionName,
          {
            method: "POST",
            headers: {
              apikey: SUPABASE_PUBLISHABLE_KEY,
              Authorization: "Bearer " + SUPABASE_PUBLISHABLE_KEY,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
          },
        );
        const body = await response.text();
        let data = null;
        try {
          data = body ? JSON.parse(body) : null;
        } catch {
          data = body;
        }
        if (!response.ok) {
          const message =
            data && typeof data === "object"
              ? data.message ||
                data.details ||
                data.hint ||
                JSON.stringify(data)
              : String(data || response.statusText);
          throw new Error(
            message || "Supabase request failed: " + response.status,
          );
        }
        return data;
      }
      function getAdminAccessToken() {
        try {
          return sessionStorage.getItem("apniBus_admin_access_token") || "";
        } catch {
          return "";
        }
      }
      function getAdminRefreshToken() {
        try {
          return sessionStorage.getItem("apniBus_admin_refresh_token") || "";
        } catch {
          return "";
        }
      }
      function expireAdminSession() {
        try {
          sessionStorage.removeItem("apniBus_admin_session");
          sessionStorage.removeItem("apniBus_admin_access_token");
          sessionStorage.removeItem("apniBus_admin_refresh_token");
        } catch (_) {}
        window.dispatchEvent(new CustomEvent("admin-session-expired"));
      }
      async function adminAuthRequest(path, options = {}) {
        const response = await fetch(SUPABASE_URL.replace(/\/$/, "") + path, {
          ...options,
          headers: {
            apikey: SUPABASE_PUBLISHABLE_KEY,
            "Content-Type": "application/json",
            ...(options.headers || {}),
          },
        });
        const raw = await response.text();
        let data = null;
        try {
          data = raw ? JSON.parse(raw) : null;
        } catch {
          data = raw;
        }
        if (!response.ok) {
          throw new Error(
            data?.msg ||
              data?.message ||
              data?.error_description ||
              data?.message ||
              (typeof data === "string"
                ? data
                : "Request failed: " + response.status),
          );
        }
        return data;
      }
      let adminRefreshInProgress = null;
      async function refreshAdminAccessToken() {
        if (adminRefreshInProgress) return adminRefreshInProgress;
        const refreshToken = getAdminRefreshToken();
        if (!refreshToken)
          throw new Error(
            "Your admin session has expired. Please log in again.",
          );
        adminRefreshInProgress = (async () => {
          const data = await adminAuthRequest(
            "/auth/v1/token?grant_type=refresh_token",
            {
              method: "POST",
              body: JSON.stringify({ refresh_token: refreshToken }),
            },
          );
          if (!data.access_token || !data.refresh_token)
            throw new Error(
              "The session could not be refreshed. Please log in again.",
            );
          sessionStorage.setItem(
            "apniBus_admin_access_token",
            data.access_token,
          );
          sessionStorage.setItem(
            "apniBus_admin_refresh_token",
            data.refresh_token,
          );
          return data.access_token;
        })();
        try {
          return await adminRefreshInProgress;
        } finally {
          adminRefreshInProgress = null;
        }
      }
      async function adminBusRequest(path, options = {}) {
        const { includeHeaders = false, ...requestOptions } = options;
        let token = getAdminAccessToken();
        if (!token) {
          expireAdminSession();
          throw new Error("Your admin session has expired. Please log in again.");
        }
        const send = (accessToken) =>
          fetch(SUPABASE_URL.replace(/\/$/, "") + path, {
            ...requestOptions,
            headers: {
              apikey: SUPABASE_PUBLISHABLE_KEY,
              Authorization: "Bearer " + accessToken,
              "Content-Type": "application/json",
              ...(requestOptions.headers || {}),
            },
          });
        let response = await send(token);
        if (response.status === 401) {
          try {
            token = await refreshAdminAccessToken();
            response = await send(token);
          } catch (_) {
            expireAdminSession();
            throw new Error("Your admin session has expired. Please log in again.");
          }
          if (response.status === 401) {
            expireAdminSession();
            throw new Error("Your admin session has expired. Please log in again.");
          }
        }
        const raw = await response.text();
        let data = null;
        try {
          data = raw ? JSON.parse(raw) : null;
        } catch {
          data = raw;
        }
        if (!response.ok)
          throw new Error(
            data?.error ||
              data?.message ||
              data?.details ||
              data?.hint ||
              (typeof data === "string"
                ? data
                : "Supabase request failed: " + response.status),
          );
        return includeHeaders ? { data, headers: response.headers } : data;
      }
      window.busTripAdminCustomerManagement = (payload) =>
        adminBusRequest("/functions/v1/admin-customer-management", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      function updateAdminPromoPreview() {
        const value = (id, fallback) => $(id)?.value?.trim() || fallback;
        $("adminPromoPreviewEyebrow").textContent = value("adminPromoEyebrow", "PLAN YOUR JOURNEY");
        $("adminPromoPreviewTitle").textContent = value("adminPromoTitle", "Where to next?");
        $("adminPromoPreviewSubtitle").textContent = value("adminPromoSubtitle", "Find a bus for your next trip.");
        $("adminPromoPreviewCta").textContent = value("adminPromoCta", "Explore now →");
        $("adminPromoPreview").style.opacity = $("adminPromoEnabled").checked ? "1" : ".48";
      }
      function updateAdminCampaignPreview() {
        const type = $("adminCampaignType").value;
        const labels = { greeting: "TRAVEL GREETING", festival: "FESTIVAL GREETING", update: "SERVICE UPDATE", offer: "TRAVEL OFFER", promo: "SPECIAL PROMOTION" };
        $("adminCampaignPreviewType").textContent = labels[type] || "CUSTOMER CAMPAIGN";
        $("adminCampaignPreviewTitle").textContent = $("adminCampaignTitle").value.trim() || "Happy Diwali!";
        $("adminCampaignPreviewMessage").textContent = $("adminCampaignMessage").value.trim() || "Wishing you a bright and joyful journey this festive season.";
        $("adminCampaignPreviewCta").textContent = $("adminCampaignCta").value.trim() || "Explore offers";
        $("adminCampaignPreview").style.opacity = $("adminCampaignEnabled").checked ? "1" : ".48";
      }
      async function loadAdminHomePromo() {
        const status = $("adminPromoStatus");
        status.textContent = "Loading current promo…";
        try {
          const rows = await adminBusRequest("/rest/v1/bt_app_settings?select=promo_enabled,promo_eyebrow,promo_title,promo_subtitle,promo_cta,promo_link,campaign_enabled,campaign_type,campaign_title,campaign_message,campaign_cta,campaign_link,campaign_show_on_launch,campaign_updated_at&id=eq.home_promo");
          const promo = rows?.[0];
          if (!promo) throw new Error("Promo settings were not found. Apply the customer home promo migration first.");
          $("adminPromoEnabled").checked = promo.promo_enabled !== false;
          $("adminPromoEyebrow").value = promo.promo_eyebrow || "";
          $("adminPromoTitle").value = promo.promo_title || "";
          $("adminPromoSubtitle").value = promo.promo_subtitle || "";
          $("adminPromoCta").value = promo.promo_cta || "";
          $("adminPromoLink").value = promo.promo_link || "";
          updateAdminPromoPreview();
          status.textContent = "Published settings loaded";
          $("adminCampaignEnabled").checked = promo.campaign_enabled === true;
          $("adminCampaignType").value = promo.campaign_type || "greeting";
          $("adminCampaignShowOnLaunch").checked = promo.campaign_show_on_launch !== false;
          $("adminCampaignTitle").value = promo.campaign_title || "";
          $("adminCampaignMessage").value = promo.campaign_message || "";
          $("adminCampaignCta").value = promo.campaign_cta || "";
          $("adminCampaignLink").value = promo.campaign_link || "";
          updateAdminCampaignPreview();
          $("adminCampaignStatus").textContent = "Campaign settings loaded";
        } catch (error) { status.textContent = error.message; }
      }
      $("adminHomePromoForm").addEventListener("input", updateAdminPromoPreview);
      $("adminHomePromoForm").addEventListener("change", updateAdminPromoPreview);
      $("adminHomePromoForm").addEventListener("submit", async (event) => {
        event.preventDefault();
        const status = $("adminPromoStatus");
        const link = $("adminPromoLink").value.trim();
        if (link) {
          try { const url = new URL(link); if (!["https:", "http:"].includes(url.protocol)) throw new Error(); }
          catch { $("adminPromoLink").setCustomValidity("Enter a valid http:// or https:// URL."); $("adminPromoLink").reportValidity(); return; }
        }
        $("adminPromoLink").setCustomValidity("");
        const button = $("adminPromoSave"); button.disabled = true; status.textContent = "Publishing…";
        const payload = { promo_enabled: $("adminPromoEnabled").checked, promo_eyebrow: $("adminPromoEyebrow").value.trim(), promo_title: $("adminPromoTitle").value.trim(), promo_subtitle: $("adminPromoSubtitle").value.trim(), promo_cta: $("adminPromoCta").value.trim(), promo_link: link, updated_at: new Date().toISOString() };
        try {
          await adminBusRequest("/rest/v1/bt_app_settings?id=eq.home_promo", { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(payload) });
          status.textContent = "Promo published for customers"; closeAdminEditor("adminHomePromoForm", false);
        } catch (error) { status.textContent = "Could not publish: " + error.message; }
        finally { button.disabled = false; }
      });
      updateAdminPromoPreview();
      $("adminCampaignForm").addEventListener("input", updateAdminCampaignPreview);
      $("adminCampaignForm").addEventListener("change", updateAdminCampaignPreview);
      $("adminCampaignForm").addEventListener("submit", async (event) => {
        event.preventDefault();
        const status = $("adminCampaignStatus");
        const enabled = $("adminCampaignEnabled").checked;
        const title = $("adminCampaignTitle").value.trim();
        const message = $("adminCampaignMessage").value.trim();
        const link = $("adminCampaignLink").value.trim();
        if (enabled && (!title || !message)) { status.textContent = "Enter a title and message before publishing."; return; }
        if (link) {
          try { const url = new URL(link); if (!["https:", "http:"].includes(url.protocol)) throw new Error(); }
          catch { $("adminCampaignLink").setCustomValidity("Enter a valid http:// or https:// URL."); $("adminCampaignLink").reportValidity(); return; }
        }
        $("adminCampaignLink").setCustomValidity("");
        const button = $("adminCampaignSave"); button.disabled = true; status.textContent = "Publishing campaign…";
        const payload = { campaign_enabled: enabled, campaign_type: $("adminCampaignType").value, campaign_title: title, campaign_message: message, campaign_cta: $("adminCampaignCta").value.trim() || "Explore now", campaign_link: link, campaign_show_on_launch: $("adminCampaignShowOnLaunch").checked, campaign_updated_at: new Date().toISOString(), updated_at: new Date().toISOString() };
        try {
          await adminBusRequest("/rest/v1/bt_app_settings?id=eq.home_promo", { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(payload) });
          status.textContent = enabled ? "Campaign published to the customer app" : "Campaign turned off for customers"; closeAdminEditor("adminCampaignForm", false);
        } catch (error) { status.textContent = "Could not publish: " + error.message; }
        finally { button.disabled = false; }
      });
      updateAdminCampaignPreview();
      let editingBusId = null;

      // Realtime listener for admin notification inserts and read-state updates.
      let adminNotificationRealtimeClient = null;
      let adminNotificationRealtimeChannel = null;
      let adminNotificationRealtimeToken = "";
      let adminNotificationRefreshTimer = null;
      async function startAdminNotificationRealtime() {
        const token = getAdminAccessToken();
        if (!token || !isSupabaseConfigured || !window.supabase?.createClient)
          return;
        if (adminNotificationRealtimeChannel && adminNotificationRealtimeToken === token)
          return;
        if (adminNotificationRealtimeChannel) {
          await adminNotificationRealtimeClient.removeChannel(adminNotificationRealtimeChannel);
          adminNotificationRealtimeChannel = null;
        }
        if (!adminNotificationRealtimeClient) {
          adminNotificationRealtimeClient = window.supabase.createClient(
            SUPABASE_URL,
            SUPABASE_PUBLISHABLE_KEY,
            { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
          );
        }
        adminNotificationRealtimeToken = token;
        // Realtime must use the logged-in Admin JWT so Supabase applies table RLS.
        await adminNotificationRealtimeClient.realtime.setAuth(token);
        adminNotificationRealtimeChannel = adminNotificationRealtimeClient
          .channel("admin-notifications-live")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "admin_notifications" },
            () => {
              clearTimeout(adminNotificationRefreshTimer);
              adminNotificationRefreshTimer = setTimeout(() => {
                loadAdminNotifications();
              }, 250);
            },
          )
          .subscribe((status) => {
            if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
              console.warn("Admin notification Realtime status:", status);
            }
          });
      }
      async function stopAdminNotificationRealtime() {
        clearTimeout(adminNotificationRefreshTimer);
        if (adminNotificationRealtimeChannel && adminNotificationRealtimeClient) {
          await adminNotificationRealtimeClient.removeChannel(adminNotificationRealtimeChannel);
        }
        adminNotificationRealtimeChannel = null;
        adminNotificationRealtimeToken = "";
      }
      const refreshNotificationsButton = $("refreshNotificationsBtn");
      if (refreshNotificationsButton)
        refreshNotificationsButton.addEventListener(
          "click",
          loadAdminNotifications,
        );

      const adminNotificationBell = $("adminNotificationBell");

      if (adminNotificationBell) {
        adminNotificationBell.addEventListener("click", () => {
          const notificationTab = document.querySelector(
            '.admin-nav-btn[data-admin-target="notifications"]',
          );

          if (notificationTab) {
            notificationTab.click();
            loadAdminNotifications();
          }
        });
      }

      const markAllNotificationsReadButton = $(
        "markAllNotificationsReadBtn",
      );

      if (markAllNotificationsReadButton) {
        markAllNotificationsReadButton.addEventListener("click", async () => {
          if (!confirm("Mark all unread notifications as read?")) {
            return;
          }

          markAllNotificationsReadButton.disabled = true;
          markAllNotificationsReadButton.setAttribute("aria-busy", "true");

          try {
            await adminBusRequest(
              "/rest/v1/admin_notifications?is_read=eq.false",
              {
                method: "PATCH",
                headers: {
                  Prefer: "return=minimal",
                },
                body: JSON.stringify({
                  is_read: true,
                }),
              },
            );

            await loadAdminNotifications();
            alert("All notifications have been marked as read.");
          } catch (error) {
            alert("Could not update notifications: " + error.message);
          } finally {
            markAllNotificationsReadButton.disabled = false;
            markAllNotificationsReadButton.removeAttribute("aria-busy");
          }
        });
      }
      async function loadAdminBookingsFromSupabase(limit = 25, offset = 0) {
        // current bookings are stored in app_bookings, not the legacy bookings table.
        const [rows, operators, buses, trips] = await Promise.all([
          adminBusRequest(
            "/rest/v1/app_bookings?select=id,pnr,trip_id,customer_name,customer_phone,customer_email,boarding_name_snapshot,dropping_name_snapshot,seats,fare,status,payment_method,payment_status,passenger_details,created_at,cancelled_at&order=created_at.desc&limit=" +
              encodeURIComponent(limit) +
              "&offset=" + encodeURIComponent(offset),
          ),
          adminBusRequest("/rest/v1/app_operators?select=id,operator_name").catch(() => []),
          adminBusRequest("/rest/v1/app_buses?select=id,operator_id,bus_name,bus_number,bus_type").catch(() => []),
          adminBusRequest("/rest/v1/app_trips?select=id,bus_id").catch(() => []),
        ]);
        if (!Array.isArray(rows)) return [];
        const mappedRows = await mapWithConcurrency(rows, 6, async (row) => {
          let ticket = null;
          try {
            const found = await adminBusRequest(
              "/rest/v1/rpc/app_lookup_booking",
              {
                method: "POST",
                body: JSON.stringify({ p_pnr: row.pnr }),
              },
            );
            ticket = Array.isArray(found) ? found[0] : found;
          } catch (err) {
            console.warn("Ticket detail lookup failed for", row.pnr, err);
          }
          const trip = trips.find((item) => String(item.id) === String(row.trip_id));
          const busId = row.bus_id || trip?.bus_id;
          const busRecord = buses.find((item) => String(item.id) === String(busId));
          const operatorRecord = operators.find(
            (item) => String(item.id) === String(busRecord?.operator_id),
          );
          return {
              ...row,
              _ticket_details: ticket,
              bus_id: busId || row.trip_id,
              bus_name:
                ticket?.bus_name ||
                busRecord?.bus_name ||
                "Bus details unavailable",
              bus_number:
                ticket?.bus_number || ticket?.registration_number || busRecord?.bus_number || "—",
              bus_type: ticket?.bus_type || busRecord?.bus_type || "—",
              operator_name: ticket?.operator_name || operatorRecord?.operator_name || "—",
              source:
                ticket?.boarding_name ||
                row.boarding_name_snapshot ||
                "Boarding stop unavailable",
              destination:
                ticket?.dropping_name ||
                row.dropping_name_snapshot ||
                "Dropping stop unavailable",
              journey_date: ticket?.journey_date || row.journey_date || "—",
              total_fare: Number(row.fare ?? ticket?.total_fare ?? 0),
              payment_method: row.payment_method || "cash",
              payment_status: row.payment_status || "pending",
              passenger_details:
                Array.isArray(row.passenger_details) &&
                row.passenger_details.length
                  ? row.passenger_details
                  : Array.isArray(ticket?.passengers)
                    ? ticket.passengers
                    : Array.isArray(ticket?.passenger_details)
                      ? ticket.passenger_details
                      : [
                          {
                            name:
                              row.customer_name || ticket?.customer_name || "—",
                            age: ticket?.customer_age || "—",
                            phone:
                              row.customer_phone ||
                              ticket?.customer_phone ||
                              "—",
                          },
                        ],
              customer_name: row.customer_name || ticket?.customer_name || "—",
              customer_phone:
                row.customer_phone || ticket?.customer_phone || "—",
              pnr: row.pnr,
              status: row.status,
          };
        });
        return mappedRows.map((result, index) => {
          if (result?.value) return result.value;
          const row = rows[index];
          return {
            ...row,
            bus_id: row.bus_id || row.trip_id,
            bus_name: "Bus details unavailable",
            bus_number: "—",
            bus_type: "—",
            operator_name: "—",
            source: row.boarding_name_snapshot || "Boarding stop unavailable",
            destination: row.dropping_name_snapshot || "Dropping stop unavailable",
            journey_date: row.journey_date || "—",
            total_fare: Number(row.fare || 0),
            payment_method: row.payment_method || "cash",
            payment_status: row.payment_status || "pending",
            passenger_details: Array.isArray(row.passenger_details) ? row.passenger_details : [],
            customer_name: row.customer_name || "—",
            customer_phone: row.customer_phone || "—",
            pnr: row.pnr,
            status: row.status,
          };
        });
      }
      async function cancelAdminBookingOnSupabase(pnr) {
        const result = await adminBusRequest(
          "/rest/v1/rpc/app_admin_cancel_booking",
          {
            method: "POST",
            body: JSON.stringify({ p_pnr: pnr }),
          },
        );
        return Array.isArray(result) ? result[0] : result;
      }
      async function getBookedSeatsFromSupabase(busId, date) {
        const data = await supabaseRpc("get_booked_seats", {
          p_bus_id: Number(busId),
          p_journey_date: date,
        });
        return Array.isArray(data) ? data.map(Number) : [];
      }
      function bookingFromRemote(row) {
        if (!row) return null;
        const passengers = Array.isArray(row.passenger_details)
          ? row.passenger_details
          : [];
        return {
          customerEmail: null,
          id: row.pnr,
          busId: row.bus_id,
          bus: row.bus_name || "Bus",
          busType: row.bus_type || "—",
          busNumber: row.bus_number || "—",
          operatorName: row.operator_name || "—",
          from: row.source || "",
          to: row.destination || "",
          date: row.journey_date,
          seats: Array.isArray(row.seats) ? row.seats.map(Number) : [],
          seatLabels: passengers.map((person) => person.seat_label).filter(Boolean),
          people: passengers.map((person) => ({
            name: String(person.name || ""),
            age: Number(person.age || 0),
            gender: String(person.gender || ""),
            seat_no: Number(person.seat_no || 0),
            seat_label: String(person.seat_label || ""),
          })),
          total: Number(row.total_fare || 0),
          paymentMethod: row.payment_method || "cash",
          paymentStatus: row.payment_status || "pending",
          status: row.status || "confirmed",
          createdAt: row.created_at || null,
          cancelledAt: row.cancelled_at || null,
        };
      }

      // Build one consistent ticket object for All Bookings, Recent Bookings and PNR Search.
      function adminBookingToTicket(row, ticket = {}) {
        if (!row && !ticket) return null;
        const passengerRows =
          (Array.isArray(row?.passenger_details) && row.passenger_details.length
            ? row.passenger_details
            : Array.isArray(ticket?.passengers) && ticket.passengers.length
              ? ticket.passengers
              : Array.isArray(ticket?.passenger_details)
                ? ticket.passenger_details
                : []);
        const people = passengerRows.map((person) => ({
          name: String(person?.name || person?.passenger_name || "—"),
          age: person?.age ?? person?.passenger_age ?? "—",
          gender: String(person?.gender || ""),
          seat_label: String(person?.seat_label || ""),
          phone: String(person?.phone || person?.mobile || person?.passenger_phone || "—"),
          is_disabled: person?.is_disabled === true,
        }));
        if (!people.length) {
          people.push({
            name: row?.customer_name || ticket?.customer_name || "—",
            age: ticket?.customer_age || "—",
            phone: row?.customer_phone || ticket?.customer_phone || "—",
          });
        }
        const rawSeats = Array.isArray(row?.seats) ? row.seats : ticket?.seats;
        return {
          id: row?.pnr || row?.booking_pnr || ticket?.booking_pnr || ticket?.pnr || "",
          busId: row?.trip_id || row?.bus_id || null,
          bus: row?.bus_name || ticket?.bus_name || ticket?.bus_type || "Bus details unavailable",
          busType: row?.bus_type || ticket?.bus_type || "—",
          busNumber: row?.bus_number || ticket?.bus_number || ticket?.registration_number || "—",
          operatorName: row?.operator_name || ticket?.operator_name || "—",
          from: row?.source || ticket?.boarding_name || row?.boarding_name_snapshot || "",
          to: row?.destination || ticket?.dropping_name || row?.dropping_name_snapshot || "",
          date: row?.journey_date || ticket?.journey_date || "—",
          departureTime: row?.departure_time || ticket?.boarding_time || "—",
          boardingTime: row?.boarding_time || ticket?.boarding_time || "—",
          droppingTime: row?.dropping_time || ticket?.dropping_time || "—",
          seats: Array.isArray(rawSeats) ? rawSeats.map(Number) : [],
          seatLabels: passengerRows.map((person) => person?.seat_label).filter(Boolean),
          people,
          total: Number(row?.total_fare ?? row?.fare ?? ticket?.total_fare ?? 0),
          paymentMethod: row?.payment_method || ticket?.payment_method || "cash",
          paymentStatus: row?.payment_status || ticket?.payment_status || "pending",
          status: row?.status || ticket?.booking_status || ticket?.status || "confirmed",
          createdAt: row?.created_at || ticket?.booked_at || ticket?.created_at || null,
          cancelledAt: row?.cancelled_at || ticket?.cancelled_at || null,
          customerName: row?.customer_name || ticket?.customer_name || "—",
          customerPhone: row?.customer_phone || ticket?.customer_phone || "—",
          customerEmail: row?.customer_email || ticket?.customer_email || "",
        };
      }

      async function loadBusesFromSupabase() {
        if (!isSupabaseConfigured) {
          console.info(
            "Supabase is not configured yet; demo buses are being used.",
          );
          return;
        }
        try {
          const response = await fetch(
            SUPABASE_URL.replace(/\/$/, "") +
              "/rest/v1/buses?select=id,bus_name,bus_type,source,destination,departure_time,arrival_time,fare,total_seats&order=id.asc",
            {
              headers: {
                apikey: SUPABASE_PUBLISHABLE_KEY,
                Authorization: "Bearer " + SUPABASE_PUBLISHABLE_KEY,
              },
            },
          );
          if (!response.ok) {
            throw new Error("Supabase request failed: " + response.status);
          }
          const rows = await response.json();
          buses = rows.map((row) => ({
            id: row.id,
            name: row.bus_name,
            type: row.bus_type || "Bus",
            from: row.source,
            to: row.destination,
            departure: row.departure_time || "--:--",
            arrival: row.arrival_time || "--:--",
            fare: Number(row.fare || 0),
            totalSeats: Number(row.total_seats || 20),
          }));
          localStorage.setItem("apniBus_buses", JSON.stringify(buses));
          console.info("Buses loaded from Supabase:", buses.length);
        } catch (error) {
          console.error(error);
          alert(
            "Could not load the bus list from Supabase. Check the project URL, publishable key, and SELECT policy for the buses table.",
          );
        } finally {
          busesLoading = false;
        }
      }
      // current bus/trip data is loaded by the current admin/customer loaders below.
      // Do not run the current public.buses loader automatically on page refresh.
      let bus = null;
      let seats = [];
      let from = "";
      let to = "";
      let journeyDate = "";
      function save() {
        try {
          localStorage.setItem("apniBus_buses", JSON.stringify(buses));
          localStorage.setItem("apniBus_bookings", JSON.stringify(bookings));
          return true;
        } catch {
          alert("Could not save the data. Check your browser storage settings.");
          return false;
        }
      }
      function addText(tag, value, parent) {
        const el = document.createElement(tag);
        el.textContent = String(value ?? "");
        parent.appendChild(el);
        return el;
      }
      function money(value) {
        return "₹" + Number(value || 0).toLocaleString("en-IN");
      }
      function seatLabelsForBooking(booking) {
        const explicit = booking?.seatLabels || booking?.seat_labels;
        if (Array.isArray(explicit) && explicit.length) return explicit.map(String);
        const seats = Array.isArray(booking?.seats) ? booking.seats : [];
        const people = booking?.passenger_details || booking?.people || [];
        const labels = new Map((Array.isArray(people) ? people : []).map((person) => [Number(person?.seat_no), person?.seat_label]).filter(([id, label]) => Number.isFinite(id) && label));
        return seats.map((seat) => labels.get(Number(seat)) || String(seat));
      }
      function today() {
        const d = new Date();
        return (
          d.getFullYear() +
          "-" +
          String(d.getMonth() + 1).padStart(2, "0") +
          "-" +
          String(d.getDate()).padStart(2, "0")
        );
      }

      let calendarMonth = new Date(
        new Date().getFullYear(),
        new Date().getMonth(),
        1,
      );
      const monthNames = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
      ];
      function formatJourneyDate(iso) {
        if (!iso) return "Select your journey date";
        const [y, m, d] = iso.split("-").map(Number);
        return (
          String(d).padStart(2, "0") +
          "/" +
          String(m).padStart(2, "0") +
          "/" +
          y
        );
      }
      function shortJourneyDate(iso) {
        const [y, m, d] = iso.split("-").map(Number);
        const dt = new Date(y, m - 1, d);
        return {
          day: String(d).padStart(2, "0"),
          weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][
            dt.getDay()
          ],
        };
      }
      function updateJourneyDateUI() {
        const selected = $("date").value || today();
        const t = today();
        $("journeyDateEyebrow").textContent =
          selected === t ? "JOURNEY DATE · TODAY" : "JOURNEY DATE";
        $("journeyDateLabel").textContent = formatJourneyDate(selected);
        const host = $("journeyDateSuggestions");
        host.replaceChildren();
        for (let i = 0; i < 7; i++) {
          const dt = new Date();
          dt.setHours(12, 0, 0, 0);
          dt.setDate(dt.getDate() + i);
          const iso =
            dt.getFullYear() +
            "-" +
            String(dt.getMonth() + 1).padStart(2, "0") +
            "-" +
            String(dt.getDate()).padStart(2, "0");
          const parts = shortJourneyDate(iso);
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className =
            "journey-date-chip" + (iso === selected ? " selected" : "");
          const small = document.createElement("small");
          small.textContent =
            i === 0 ? "Today" : i === 1 ? "Tomorrow" : parts.weekday;
          const strong = document.createElement("strong");
          strong.textContent = parts.day;
          const month = document.createElement("small");
          month.textContent = dt.toLocaleString("en-IN", { month: "short" });
          btn.append(small, strong, month);
          btn.setAttribute("aria-pressed", String(iso === selected));
          btn.onclick = () => selectJourneyDate(iso);
          host.appendChild(btn);
        }
      }
      function selectJourneyDate(iso) {
        if (iso < today()) return;
        $("date").value = iso;
        updateJourneyDateUI();
        $("journeyCalendarBackdrop").hidden = true;
        $("dateDisplay").setAttribute("aria-expanded", "false");
      }
      function renderJourneyCalendar() {
        const min = today();
        const year = calendarMonth.getFullYear(),
          month = calendarMonth.getMonth();
        $("calendarMonthLabel").textContent = monthNames[month] + " " + year;
        $("calendarPrev").disabled =
          year < Number(min.slice(0, 4)) ||
          (year === Number(min.slice(0, 4)) &&
            month <= Number(min.slice(5, 7)) - 1);
        $("calendarNext").disabled = false;
        const weekdays = $("calendarWeekdays");
        weekdays.replaceChildren();
        ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].forEach((x) => {
          const el = document.createElement("span");
          el.textContent = x;
          weekdays.appendChild(el);
        });
        const days = $("calendarDays");
        days.replaceChildren();
        const firstDay = new Date(year, month, 1).getDay();
        const count = new Date(year, month + 1, 0).getDate();
        for (let i = 0; i < firstDay; i++) {
          const blank = document.createElement("span");
          days.appendChild(blank);
        }
        for (let day = 1; day <= count; day++) {
          const iso =
            year +
            "-" +
            String(month + 1).padStart(2, "0") +
            "-" +
            String(day).padStart(2, "0");
          const btn = document.createElement("button");
          btn.type = "button";
          btn.textContent = String(day);
          btn.disabled = iso < min;
          if (iso === min) btn.classList.add("today");
          if (iso === $("date").value) btn.classList.add("selected");
          btn.setAttribute("aria-label", formatJourneyDate(iso));
          btn.onclick = () => selectJourneyDate(iso);
          days.appendChild(btn);
        }
      }
      $("dateDisplay").addEventListener("click", function () {
        const backdrop = $("journeyCalendarBackdrop");
        backdrop.hidden = false;
        this.setAttribute("aria-expanded", "true");
        const selected = $("date").value || today();
        const [y, m] = selected.split("-").map(Number);
        calendarMonth = new Date(y, m - 1, 1);
        renderJourneyCalendar();
      });
      $("calendarPrev").onclick = () => {
        calendarMonth = new Date(
          calendarMonth.getFullYear(),
          calendarMonth.getMonth() - 1,
          1,
        );
        renderJourneyCalendar();
      };
      $("calendarNext").onclick = () => {
        calendarMonth = new Date(
          calendarMonth.getFullYear(),
          calendarMonth.getMonth() + 1,
          1,
        );
        renderJourneyCalendar();
      };
      $("journeyCalendarBackdrop").addEventListener("click", (e) => {
        if (e.target.id === "journeyCalendarBackdrop") {
          $("journeyCalendarBackdrop").hidden = true;
          $("dateDisplay").setAttribute("aria-expanded", "false");
        }
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !$("journeyCalendarBackdrop").hidden) {
          $("journeyCalendarBackdrop").hidden = true;
          $("dateDisplay").setAttribute("aria-expanded", "false");
        }
      });

      function statusOf(b) {
        const raw = String(b?.status || b?.booking_status || "confirmed").toLowerCase();
        if (raw === "cancelled") return "cancelled";
        const journey = String(b?.date || b?.journey_date || "").slice(0, 10);
        const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
        if (raw === "completed" || (journey && journey < today)) return "completed";
        if (raw === "pending") return "pending";
        return "confirmed";
      }
      function findBus(id) {
        return buses.find((b) => String(b.id) === String(id));
      }
      let restoringAppNavigation = false;
      let lastAppNavigationPanel = history.state?.busTripNavigation ? history.state.panel : null;
      const bookingPreviousPanel = {
        searchPanel: null,
        results: "searchPanel",
        seatPanel: "results",
        passengerPanel: "seatPanel",
        reviewPanel: "passengerPanel",
        ticketPanel: "searchPanel",
      };
      function recordAppNavigation(panel, tab) {
        if (restoringAppNavigation) return;
        const current = history.state;
        if (current?.busTripNavigation && current.panel === panel) return;
        const hasBookingPrevious = Object.prototype.hasOwnProperty.call(bookingPreviousPanel, panel);
        const previousPanel = hasBookingPrevious
          ? bookingPreviousPanel[panel]
          : (current?.busTripNavigation ? current.panel : null);
        try {
          history.pushState({ busTripNavigation: true, panel, tab, previousPanel }, "", window.location.href);
          lastAppNavigationPanel = panel;
        } catch (_) {}
      }
      function replaceAppNavigation(panel, tab) {
        const previousPanel = bookingPreviousPanel[panel] ?? null;
        try {
          history.replaceState({ busTripNavigation: true, panel, tab, previousPanel }, "", window.location.href);
          lastAppNavigationPanel = panel;
        } catch (_) {}
      }
      function restoreAppNavigation(state) {
        if (!state?.busTripNavigation || !state.panel) return;
        restoringAppNavigation = true;
        try {
          const tab = state.tab || (state.panel === "dashboardPanel" ? "customerTab" : state.panel.startsWith("admin") ? "adminTab" : "bookTab");
          saveActiveTab(tab);
          if (state.panel === "searchPanel") { showCustomer(); return; }
          if (state.panel === "dashboardPanel") { showDashboard(); return; }
          if (state.panel === "adminPanel" || state.panel === "adminLoginPanel") { showAdmin(); return; }
          ["searchPanel", "results", "seatPanel", "passengerPanel", "reviewPanel", "ticketPanel", "dashboardPanel", "adminPanel", "adminLoginPanel", "authPanel", "pnrPanel"].forEach((id) => { const element = $(id); if (element) element.hidden = true; });
          const restoredPanel = state.panel === "paymentPanel" ? "reviewPanel" : state.panel;
          const target = $(restoredPanel);
          if (target) target.hidden = false;
          if (["results", "seatPanel", "passengerPanel", "reviewPanel", "paymentPanel", "ticketPanel"].includes(state.panel)) $("searchPanel").hidden = true;
          window.scrollTo({ top: 0, behavior: "instant" });
        } finally {
          lastAppNavigationPanel = state.panel;
          restoringAppNavigation = false;
        }
      }
      function navigateAppBack(fallback, expectedPanel) {
        const current = history.state;
        if (current?.busTripNavigation && current.previousPanel === expectedPanel) { history.back(); return; }
        fallback();
        if (expectedPanel) replaceAppNavigation(expectedPanel, "bookTab");
      }
      window.addEventListener("popstate", (event) => {
        if (event.state?.busTripNavigation && event.state.panel === lastAppNavigationPanel) {
          history.back();
          return;
        }
        if (visible("reviewPanel") && event.state?.panel === "passengerPanel") {
          if (cashfreeCheckoutInProgress || paymentVerificationInProgress) { history.forward(); return; }
          if (q("paymentStatus").dataset.state === "success") { history.forward(); return; }
          if (paymentSuccessTimer) { clearTimeout(paymentSuccessTimer); paymentSuccessTimer = null; }
          activePaymentBooking = null; activePaymentPayload = null; activePaymentOrder = null;
          sessionStorage.removeItem("bustrip_cashfree_pending");
          sessionStorage.removeItem("bookmyseat_cashfree_pending");
        }
        restoreAppNavigation(event.state);
      });
      function saveActiveTab(tabName) {
        // Keep one canonical value in storage while accepting older saved values.
        const canonicalTab =
          tabName === "admin" || tabName === "adminPanel" ? "adminTab" : tabName;
        try {
          localStorage.setItem("apniBus_activeTab", canonicalTab);
        } catch (_) {}
        ["bookTab", "customerTab", "adminTab"].forEach((id) => {
          const button = $(id);
          if (!button) return;
          if (id === canonicalTab) button.setAttribute("aria-current", "page");
          else button.removeAttribute("aria-current");
        });
      }
      function showCustomer() {
        window.resetBusTripAdminWorkflow?.();
        try {
          sessionStorage.removeItem(BOOKING_AUTH_RETURN_KEY);
        } catch (_) {}
        saveActiveTab("bookTab");
        recordAppNavigation("searchPanel", "bookTab");
        ["searchPanel", "pnrPanel"].forEach((id) => {
          $(id).hidden = false;
        });
        [
          "results",
          "seatPanel",
          "passengerPanel",
          "reviewPanel",
          "paymentPanel",
          "ticketPanel",
          "dashboardPanel",
          "adminPanel",
          "adminLoginPanel",
          "authPanel",
        ].forEach((id) => {
          const panel = $(id);
          if (panel) panel.hidden = true;
        });
      }
      function showDashboard() {
        window.resetBusTripAdminWorkflow?.();
        saveActiveTab("customerTab");
        if (!readDemoAuthSession()) {
          recordAppNavigation("authPanel", "customerTab");
          openDemoAuth();
          return;
        }
        recordAppNavigation("dashboardPanel", "customerTab");
        [
          "searchPanel",
          "results",
          "seatPanel",
          "passengerPanel",
          "reviewPanel",
          "ticketPanel",
          "pnrPanel",
          "adminPanel",
          "adminLoginPanel",
          "authPanel",
        ].forEach((id) => {
          const panel = $(id);
          if (panel) panel.hidden = true;
        });
        $("dashboardPanel").hidden = false;
        rendercurrentAccountBookings();
        $("dashboardPanel").scrollIntoView({ behavior: "smooth" });
      }
      function showAdmin() {
        window.resetBusTripAdminWorkflow?.();
        saveActiveTab("adminTab");
        let adminLoggedIn = false;
        try {
          adminLoggedIn =
            sessionStorage.getItem("apniBus_admin_session") === "true";
        } catch {
          adminLoggedIn = false;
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
          "authPanel",
        ].forEach((id) => {
          const panel = $(id);
          if (panel) panel.hidden = true;
        });
        const adminLoginPanel = $("adminLoginPanel");
        if (!adminLoggedIn) {
          recordAppNavigation("adminLoginPanel", "adminTab");
          $("adminPanel").hidden = true;
          if (adminLoginPanel) {
            adminLoginPanel.hidden = false;
          }
          return;
        }
        if (adminLoginPanel) {
          adminLoginPanel.hidden = true;
        }
        recordAppNavigation("adminPanel", "adminTab");
        $("adminPanel").hidden = false;
        renderAdmin();
      }
      $("dashboardSearchBtn").onclick = function () {
        showCustomer();
        window.scrollTo({
          top: 0,
          behavior: "smooth",
        });
      };

      // Active tab restoration is intentionally deferred until customer/admin
      // authentication listeners have been registered below.

      $("date").value = today();
      updateJourneyDateUI();

      $("searchForm").onsubmit = async function (e) {
        e.preventDefault();
        if (busesLoading) {
          alert(
            "The bus list is still loading. Please search again in 2–3 seconds.",
          );
          return;
        }
        from = $("from").value.trim();
        to = $("to").value.trim();
        journeyDate = $("date").value;
        if (from.toLowerCase() === to.toLowerCase()) {
          alert("Choose different origin and destination stops.");
          return;
        }
        if (!journeyDate || journeyDate < today()) {
          alert("Select a valid journey date.");
          return;
        }
        const busList = $("busList");
        busList.replaceChildren();
        const matches = buses.filter(
          (b) =>
            b.from.trim().toLowerCase() === from.toLowerCase() &&
            b.to.trim().toLowerCase() === to.toLowerCase(),
        );
        if (!matches.length)
          addText("p", "No buses were found for this route.", busList);
        try {
          for (const b of matches) {
            const booked = await getBookedSeatsFromSupabase(b.id, journeyDate);
            const card = document.createElement("div");
            card.className = "bus bus-result-card";
            const title = addText("h3", b.name, card);
            title.className = "bus-card-title";
            const service = addText(
              "p",
              "Bus Type: " + b.type + "; Departure: " + b.departure + "; Arrival: " + b.arrival,
              card,
            );
            service.className = "bus-card-meta";
            const route = addText("p", from + " → " + to, card);
            route.className = "bus-card-route";
            const fare = addText("h3", money(b.fare) + " per seat", card);
            fare.className = "bus-card-fare";
            const available = (b.totalSeats || 20) - booked.length;
            const availability = addText(
              "p",
              Math.max(0, available) + " seats available",
              card,
            );
            availability.className = "bus-card-availability";
            const btn = addText("button", "Select Seats", card);
            btn.type = "button";
            btn.className = "bus-card-select";
            btn.disabled = available <= 0;
            btn.onclick = () => openSeats(b, card);
            busList.appendChild(card);
          }
        } catch (error) {
          console.error(error);
          alert(
            "Could not load seat availability. Check the Supabase get_booked_seats function and permissions. Details: " +
              error.message,
          );
          return;
        }
        $("results").hidden = false;
        $("seatPanel").hidden = true;
        $("passengerPanel").hidden = true;
        $("ticketPanel").hidden = true;
        $("results").scrollIntoView({ behavior: "smooth" });
      };
      async function openSeats(selectedBus, card) {
        bus = selectedBus;
        seats = [];
        $("busInfo").textContent =
          "Bus: " + bus.name + "; Fare: " + money(bus.fare) + " per seat";
        const list = $("seatList");
        list.replaceChildren();
        $("seatPanel").hidden = false;
        addText("p", "Refreshing seat availability…", list);
        try {
          const booked = await getBookedSeatsFromSupabase(bus.id, journeyDate);
          list.replaceChildren();
          for (let i = 1; i <= (bus.totalSeats || 20); i++) {
            const btn = addText("button", "Seat " + i, list);
            btn.type = "button";
            btn.className = "seat";
            if (booked.includes(i)) {
              btn.disabled = true;
              btn.classList.add("booked");
              btn.title = "Already booked";
            } else {
              btn.onclick = () => {
                if (seats.includes(i)) {
                  seats = seats.filter((seat) => seat !== i);
                  btn.classList.remove("selected");
                } else {
                  seats.push(i);
                  btn.classList.add("selected");
                }
                updateTotal();
              };
            }
            if (i % 4 === 2) {
              const aisle = document.createElement("span");
              aisle.className = "seat-aisle";
              aisle.setAttribute("aria-hidden", "true");
              list.appendChild(aisle);
            }
          }
        } catch (error) {
          list.replaceChildren();
          addText("p", "Could not load the seat map: " + error.message, list);
          alert(
            "Could not load seat availability. Check your Supabase setup.",
          );
          return;
        }
        updateTotal();
        $("passengerPanel").hidden = true;
        $("ticketPanel").hidden = true;
        $("seatPanel").hidden = false;
        if (card) card.insertAdjacentElement("afterend", $("seatPanel"));
        $("seatPanel").scrollIntoView({ behavior: "smooth" });
      }
      function updateTotal() {
        $("total").textContent =
          "Seats: " +
          seats.length +
          " | Total: " +
          money(seats.length * (bus ? bus.fare : 0));
      }
      $("passengerForm").onsubmit = function (e) { e.preventDefault(); showBookingPopup("Continue from passenger details to trip review and UPI payment.", true); };
      $("newSearch").onclick = function () {
        delete $("ticketPanel").dataset.newBookingConfirmation;
        showCustomer();
        window.scrollTo({ top: 0, behavior: "smooth" });
      };
      function whatsappTicketText(b) {
        const passengerNames = (b.people || [])
          .map((p) => p.name)
          .filter(Boolean)
          .join(", ");
        return [
          "BUSTRIP – TICKET DETAILS",
          "Booking Status: " + statusOf(b).toUpperCase(),
          statusOf(b) === "cancelled"
            ? "Cancelled On: " + cancellationDateTimeLabel(b.cancelledAt)
            : "",
          "PNR: " + (b.id || "—"),
          "Bus: " + (b.bus || "—"),
          "Route: " + (b.from || "—") + " → " + (b.to || "—"),
          "Journey Date: " + (b.date || "—"),
          "Seat No.: " + (seatLabelsForBooking(b).join(", ") || "—"),
          passengerNames ? "Passenger(s): " + passengerNames : "",
          "Total Fare: " + money(b.total),
          "Payment Method: " + paymentMethodLabel(b.paymentMethod),
          "Payment Status: " + paymentStatusLabel(b.paymentStatus),
          "Check booking status: https://deepesh7512.github.io/ddz-bus-booking/",
          "Please keep the PNR for reference.",
        ]
          .filter(Boolean)
          .join("\n");
      }
      function shareTicketOnWhatsApp(b) {
        if (!b || !b.id) {
          alert("Ticket details are unavailable.");
          return;
        }
        const url =
          "https://wa.me/?text=" + encodeURIComponent(whatsappTicketText(b));
        window.open(url, "_blank", "noopener,noreferrer");
      }
      function addWhatsAppShareButton(parent, booking, label) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "whatsapp-share-btn";
        button.title = "Share on WhatsApp";
        button.setAttribute("aria-label", "Share on WhatsApp");
        
      button.innerHTML = `
        <svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
          <path fill="#25D366" d="M16 2.5A13.4 13.4 0 0 0 4.4 22.6L2.5 29.5l7.1-1.9A13.5 13.5 0 1 0 16 2.5Z"/>
          <path fill="#fff" d="M22.1 18.9c-.3-.2-2-1-2.3-1.1-.3-.1-.5-.2-.7.2-.2.3-.8 1.1-1 1.3-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.7-1.7-1-.9-1.7-2-1.9-2.3-.2-.3 0-.5.1-.7l.5-.6c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.6-.1-.2-.7-1.8-1-2.4-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.7s1.2 3.1 1.4 3.3c.2.2 2.3 3.5 5.6 4.9.8.3 1.4.5 1.9.6.8.2 1.5.2 2 .1.6-.1 2-.8 2.3-1.6.3-.8.3-1.4.2-1.6-.1-.2-.3-.3-.6-.4Z"/>
        </svg>
        <span>Share</span>
      `;
        button.onclick = () => shareTicketOnWhatsApp(booking);
        parent.appendChild(button);
        return button;
      }
      function paymentMethodLabel(value) {
        return (
          {
            cash: "Cash – Pay to Bus Operator",
            upi: "UPI – Cashfree",
            pay_later: "Cash – Pay to Bus Operator",
          }[value] || "Payment method unavailable"
        );
      }
      function paymentStatusLabel(value) {
        return (
          {
            unpaid: "UNPAID – Pay to Bus Operator",
            pending: "PENDING – Payment Due",
            paid: "PAID",
            refunded: "REFUNDED",
          }[value] || "PENDING – Payment Due"
        );
      }
      function cancellationDateTimeLabel(value) {
        if (!value) return "Not available";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return "Not available";
        return date.toLocaleString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        });
      }
      function renderTicket(b) {
        delete $("ticketPanel").dataset.newBookingConfirmation;
        window.currentApniBusTicket = b;
        const generalShareButton = $("shareTicketBtn");
        if (generalShareButton) generalShareButton.hidden = false;
        const ticket = $("ticket");
        ticket.replaceChildren();
        const cancelled = statusOf(b) === "cancelled";
        const bookingStatus = statusOf(b);
        addText(
          "h3",
          cancelled
            ? "BusTrip — Cancellation Receipt"
            : "BusTrip — Booking Confirmation",
          ticket,
        );
        const status = addText(
          "p",
            "Booking Status: " + bookingStatus.toUpperCase(),
          ticket,
        );
        status.className = cancelled ? "cancelled" : bookingStatus;
        const detailsGrid = document.createElement("div");
        detailsGrid.className = "ticket-details-grid";
        [
          ["PNR", b.id],
          ["Bus Operator", b.operatorName || "—"],
          ["Bus Name", b.bus],
          ["Bus Type", b.busType || "—"],
          ["Bus Number", b.busNumber || "—"],
          ["Route", b.from + " → " + b.to],
          ["Journey Date", b.date],
          [
            "Departure",
            b.departureTime ||
              b.boardingTime ||
              findBus(b.busId)?.departure ||
              "—",
          ],
          ["Boarding Time", b.boardingTime || "—"],
          ["Dropping Time", b.droppingTime || "—"],
          ["Seat No.", seatLabelsForBooking(b).join(", ")],
          ["Total Fare", money(b.total)],
          ["Payment Method", paymentMethodLabel(b.paymentMethod)],
          ["Payment Status", paymentStatusLabel(b.paymentStatus)],
          [
            "Booking Date",
            b.createdAt ? new Date(b.createdAt).toLocaleString("en-IN") : "—",
          ],
          [
            "Cancelled On",
            cancelled && b.cancelledAt
              ? cancellationDateTimeLabel(b.cancelledAt)
              : "Not available",
          ],
        ].forEach(([label, value]) => {
          if (label === "Cancelled On" && !cancelled) return;
          const row = document.createElement("p");
          row.className = "ticket-detail-row";
          row.dataset.label = label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
          addText("strong", label, row);
          addText("span", value, row);
          detailsGrid.appendChild(row);
        });
        ticket.appendChild(detailsGrid);
        addText("h3", "Passenger Details", ticket);
        (b.people || []).forEach((p, i) => {
          const box = document.createElement("div");
          box.className = "passenger ticket-passenger-card";
          addText("span", "Seat No. " + (p.seat_label || seatLabelsForBooking(b)[i] || b.seats[i] || "—"), box, "ticket-seat-chip");
          addText("h4", p.name || "Passenger " + (i + 1), box, "ticket-passenger-name");
          const passengerMeta = document.createElement("div");
          passengerMeta.className = "ticket-passenger-meta";
          addText("p", "Age", passengerMeta);
          addText("strong", p.age || "—", passengerMeta);
          addText("p", "Gender", passengerMeta);
          addText("strong", p.gender ? p.gender[0].toUpperCase() + p.gender.slice(1) : "—", passengerMeta);
          box.appendChild(passengerMeta);
          ticket.appendChild(box);
        });
        if (cancelled) {
          const note = addText(
            "p",
            "This booking has been cancelled. Please use the PNR for reference and contact support if you need help with the refund.",
            ticket,
          );
          note.className = "cancelled";
        } else {
          addText(
            "p",
            "Booking confirmed — please keep your PNR for reference.",
            ticket,
          );
        }
        addText("p", "CONFIRMATION RECEIPT — VALID TRANSPORT TICKET", ticket);
        const ticketActions = document.createElement("div");
          ticketActions.className = "ticket-admin-actions";
          addWhatsAppShareButton(ticketActions, b, "Share Ticket");
          ticket.appendChild(ticketActions);
      }

      // =====================================
      // COMMON COMPACT PRINT TICKET
      // =====================================
      function printBookingTicket(booking) {
        if (!booking) {
          alert("Ticket details were not found.");
          return;
        }

        const oldContainer = $("directPrintContainer");
        if (oldContainer) oldContainer.remove();

        const container = document.createElement("div");
        container.id = "directPrintContainer";

        const ticket = document.createElement("div");
        ticket.className = "compact-print-ticket";

        function add(tag, value, parent, className) {
          const el = document.createElement(tag);
          el.textContent = value == null || value === "" ? "—" : String(value);
          if (className) el.className = className;
          parent.appendChild(el);
          return el;
        }

        // Header
        const header = document.createElement("div");
        header.className = "cpt-header";
        add("strong", "BUSTRIP", header);
        add("span", statusOf(booking).toUpperCase(), header, "cpt-status");
        ticket.appendChild(header);

        // PNR and Journey Date
        const pnrRow = document.createElement("div");
        pnrRow.className = "cpt-pnr-row";

        const pnrBox = document.createElement("div");
        add("small", "PNR NUMBER", pnrBox);
        add("strong", booking.id, pnrBox, "cpt-pnr");
        pnrRow.appendChild(pnrBox);
        const dateBox = document.createElement("div");
        add("small", "JOURNEY DATE", dateBox);
        add("strong", booking.date, dateBox, "cpt-date");
        pnrRow.appendChild(dateBox);
        ticket.appendChild(pnrRow);

        // Stations and Bus Details - Single Row
        const route = document.createElement("div");
        route.className = "cpt-route";

        const fromBox = document.createElement("div");
        fromBox.className = "cpt-station";
        add("small", "BOARDING STATION", fromBox);
        add("strong", booking.from, fromBox);
        add(
          "span",
          "Departure: " + (
            booking.departureTime ||
            booking.boardingTime ||
            findBus(booking.busId)?.departure ||
            "—"
          ),
          fromBox
        );

        const toBox = document.createElement("div");
        toBox.className = "cpt-station";
        add("small", "DROPPING STATION", toBox);
        add("strong", booking.to, toBox);
        add("span", "Arrival: " + (booking.droppingTime || "—"), toBox);

        const busDetails = document.createElement("div");
        busDetails.className = "cpt-bus-details";
        add("small", "BUS DETAILS", busDetails);
        add("strong", booking.bus || "—", busDetails);
        add("span", "Bus No.: " + (booking.busNumber || "—"), busDetails);
        add("span", "Boarding Before: " + (booking.boardingTime || "—"), busDetails);

        route.append(fromBox, toBox, busDetails);
        ticket.appendChild(route);
        if (statusOf(booking) === "cancelled") {
          const cancellation = document.createElement("div");
          cancellation.className = "cpt-cancellation";
          add("small", "CANCELLED ON", cancellation);
          add("strong", cancellationDateTimeLabel(booking.cancelledAt), cancellation);
          ticket.appendChild(cancellation);
        }
        // Passenger Details
        add("strong", "PASSENGERS", ticket, "cpt-section-title");

        const table = document.createElement("table");
        table.className = "cpt-passenger-table";

        const thead = document.createElement("thead");
        const heading = document.createElement("tr");

        ["Passenger Name", "Age", "Seat No."].forEach((value) => {
          add("th", value, heading);
        });

        thead.appendChild(heading);
        table.appendChild(thead);

        const tbody = document.createElement("tbody");

        (booking.people || []).forEach((person, index) => {
          const row = document.createElement("tr");
          add("td", person.name, row);
          add("td", person.age, row);
          add("td", booking.seats?.[index], row);
          tbody.appendChild(row);
        });

        table.appendChild(tbody);
        ticket.appendChild(table);

        // Fare and Payment
        const footer = document.createElement("div");
        footer.className = "cpt-footer";

        add(
          "span",
          "Payment: " + paymentStatusLabel(booking.paymentStatus),
          footer
        );

        add("strong", "Total: " + money(booking.total), footer);
        ticket.appendChild(footer);

        container.appendChild(ticket);
        document.body.appendChild(container);

        const cleanup = () => {
          container.remove();
          window.removeEventListener("afterprint", cleanup);
        };

        window.addEventListener("afterprint", cleanup);

        requestAnimationFrame(() => {
          window.print();
        });
      }


      let ticketReturnState = null;

      function saveTicketReturnPosition() {
        if (ticketReturnState) return;

        const activeAdminView = document.querySelector(".admin-nav-btn.active");

        ticketReturnState = {
          scrollY: window.scrollY,
          adminView: activeAdminView?.dataset.adminTarget || "overview",
        };

        history.pushState({ apniBusTicket: true }, "");
        lastAppNavigationPanel = "ticketPanel";
      }

      function restoreTicketReturnPosition() {
        if (!ticketReturnState) {
          $("ticketPanel").hidden = true;
          return;
        }

        const savedPosition = ticketReturnState;
        ticketReturnState = null;

        $("ticketPanel").hidden = true;
        if (history.state?.busTripNavigation) lastAppNavigationPanel = history.state.panel;

        if (!$("adminPanel").hidden && savedPosition.adminView) {
          document
            .querySelector(
              '.admin-nav-btn[data-admin-target="' +
                savedPosition.adminView +
                '"]',
            )
            ?.click();
        }

        window.scrollTo({
          top: savedPosition.scrollY,
          behavior: "instant",
        });
      }

      window.addEventListener("popstate", function () {
        if (ticketReturnState) {
          restoreTicketReturnPosition();
        }
      });

      $("ticketBackBtn").onclick = function () {
        if ($("ticketPanel").dataset.newBookingConfirmation === "true") {
          delete $("ticketPanel").dataset.newBookingConfirmation;
          navigateAppBack(() => {
            $("ticketPanel").hidden = true;
            showCustomer();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }, "searchPanel");
        } else if (ticketReturnState) {
          history.back();
        } else {
          $("ticketPanel").hidden = true;
        }
      };

      $("ticketBackdrop").addEventListener("click", function () {
        $("ticketBackBtn").click();
      });

      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && !$("ticketPanel").hidden) {
          $("ticketBackBtn").click();
        }
      });

      async function deleteAdminBookingRecords(pnr) {
        const normalizedPnr = String(pnr || "").trim().toUpperCase();
        const result = await adminBusRequest(
          "/rest/v1/rpc/app_admin_delete_booking",
          {
            method: "POST",
            body: JSON.stringify({ p_pnr: normalizedPnr }),
          },
        );
        if (result !== true && !(Array.isArray(result) && result[0] === true))
          throw new Error("The database did not confirm ticket deletion.");

        const cleanupWarnings = [];
        try {
          await adminBusRequest(
            "/rest/v1/admin_notifications?pnr=eq." + encodeURIComponent(normalizedPnr),
            { method: "DELETE" },
          );
        } catch (error) {
          cleanupWarnings.push("Notification cleanup: " + error.message);
        }
        allAdminReportRows = null;
        latestAdminReportRows = null;
        window.dispatchEvent(new Event("apniBus:admin-booking-data-changed"));
        if (typeof renderAdmin === "function") renderAdmin();
        return cleanupWarnings;
      }

      function openAdminTicket(booking, printAfter) {
        if (!printAfter) {
          saveTicketReturnPosition();
        }
        renderTicket(booking);
        const generalShareButton = $("shareTicketBtn");
        if (generalShareButton) generalShareButton.hidden = true;

        const ticket = $("ticket");
        const actions = document.createElement("div");
        actions.className = "ticket-admin-actions";

        if (statusOf(booking) !== "cancelled" && statusOf(booking) !== "completed") {
          const cancelButton = addText("button", "CANCEL BOOKING", actions);
          cancelButton.type = "button";
          cancelButton.className = "danger";

          cancelButton.onclick = async function () {
            if (
              !confirm(
                "Are you really want to cancel booking against PNR " + booking.id + " ?",
              )
            )
              return;

            cancelButton.disabled = true;
            cancelButton.textContent = "Cancelling...";

            try {
              const result = await cancelAdminBookingOnSupabase(booking.id);
              booking.status = "cancelled";
              booking.cancelledAt =
                result?.cancelled_at || new Date().toISOString();

              alert("Booking successfully cancelled.\nPNR: " + booking.id);

              openAdminTicket(booking, false);
              renderAdmin();
            } catch (error) {
              alert("Cancellation failed: " + error.message);
              cancelButton.disabled = false;
              cancelButton.textContent = "CANCEL BOOKING";
            }
          };
        }

        if (actions.childElementCount) ticket.appendChild(actions);
        if (printAfter) {
          printBookingTicket(booking);
          return;
        }

        $("ticketPanel").hidden = false;
        $("ticketPanel").scrollTop = 0;
        $("ticket").scrollTop = 0;
      }

      const adminOverviewPnrForm = $("adminOverviewPnrForm");

      if (adminOverviewPnrForm) {
        adminOverviewPnrForm.addEventListener("submit", async function (e) {
          e.preventDefault();

          const pnr = $("adminOverviewPnr").value.trim();
          const result = $("adminOverviewPnrResult");
          const button = $("adminOverviewPnrBtn");

          result.textContent = "Searching for ticket details...";
          button.disabled = true;

          try {
            const found = await adminBusRequest(
              "/rest/v1/rpc/app_lookup_booking",
              {
                method: "POST",
                body: JSON.stringify({ p_pnr: pnr }),
              },
            );
            const ticket = Array.isArray(found) ? found[0] : found;
            if (!ticket || !ticket.booking_pnr) {
              result.textContent = "No booking was found for this PNR.";
              return;
            }
            const cachedRow = (latestAdminReportRows || []).find(
              (item) => String(item.pnr || "").toUpperCase() === pnr.toUpperCase(),
            );
            const booking = adminBookingToTicket(cachedRow, ticket);
            result.textContent = "Ticket Status: " + booking.status;
            openAdminTicket(booking, false);
          } catch (error) {
            result.textContent = "Ticket search error: " + error.message;
          } finally {
            button.disabled = false;
          }
        });
      }

      const adminDeleteBookingForm = $("adminDeleteBookingForm");
      if (adminDeleteBookingForm) {
        adminDeleteBookingForm.addEventListener("submit", async (event) => {
          event.preventDefault();
          const pnrInput = $("adminDeleteBookingPnr");
          const message = $("adminDeleteBookingMessage");
          const button = $("adminDeleteBookingBtn");
          const pnr = pnrInput.value.trim().toUpperCase();
          if (!pnr) return;
          button.disabled = true;
          message.textContent = "Checking the booking PNR...";
          try {
            if (
              !confirm(
                "Permanently delete booking PNR " +
                  pnr +
                  "? This removes the ticket and linked seat allocations, including completed trips. This action cannot be undone.",
              )
            ) {
              message.textContent = "Deletion cancelled. The booking is unchanged.";
              return;
            }
            message.textContent = "Deleting booking...";
            const cleanupWarnings = await deleteAdminBookingRecords(pnr);
            pnrInput.value = "";
            message.textContent = cleanupWarnings.length
              ? "Booking " + pnr + " was deleted. " + cleanupWarnings.join(" ")
              : "Booking " + pnr + " and its linked records were deleted.";
          } catch (error) {
            message.textContent = "Could not delete booking: " + error.message;
          } finally {
            button.disabled = false;
          }
        });
      }

      const printButton = $("printBtn");
      if (printButton) {
        printButton.onclick = () => {
          printBookingTicket(window.currentApniBusTicket);
        };
      }
      const ticketPrintBtn = $("ticketPrintBtn");
      if (ticketPrintBtn) {
        ticketPrintBtn.onclick = () => {
          printBookingTicket(window.currentApniBusTicket);
        };
      }

      /* ===============================
        PNR SEARCH + PRINT TICKET
      ================================ */
      $("pnrForm").onsubmit = async function (e) {
        e.preventDefault();
        const pnr = $("lookupPnr").value.trim();
        const result = $("pnrResult");
        result.replaceChildren();
        if (!pnr) {
          addText("p", "Enter PNR number.", result);
          return;
        }
        try {
          const row = await supabaseRpc("lookup_bus_booking", { p_pnr: pnr });
          const booking = bookingFromRemote(row);
          if (!booking) {
            addText(
              "p",
              "PNR invalid. Please check.",
              result,
            );
            return;
          }
          addText("h3", "Booking Details", result);
          addText("p", "PNR: " + booking.id, result);
          addText("p", "Status: " + statusOf(booking).toUpperCase(), result);
          addText("p", "Bus: " + booking.bus, result);
          addText("p", "Route: " + booking.from + " → " + booking.to, result);
          addText("p", "Journey Date: " + booking.date, result);
          addText("p", "Seat Number: " + seatLabelsForBooking(booking).join(", "), result);
          addText("p", "Total Fare: " + money(booking.total), result);
          addText(
            "p",
            "Payment Method: " + paymentMethodLabel(booking.paymentMethod),
            result,
          );
          addText(
            "p",
            "Payment Status: " + paymentStatusLabel(booking.paymentStatus),
            result,
          );
          addText("h3", "Passenger Details", result);
          booking.people.forEach((person, i) =>
            addText(
              "p",
              "Seat: " +
                (booking.seats[i] ?? "—") +
                " | Name: " +
                person.name +
                " | Age: " +
                person.age,
              result,
            ),
          );
          const printBtn = addText("button", "Print", result);
          printBtn.type = "button";
          printBtn.onclick = function () {
            printBookingTicket(booking);
          };
          addWhatsAppShareButton(result, booking, "Share To WhatsApp");
        } catch (error) {
          console.error(error);
          addText(
            "p",
            "Some error occured. " +
              error.message,
            result,
          );
        }
      };

      // ===============================
      // ADMIN: ADD BUS
      // ===============================
      const busForm = $("busForm");
      if (busForm)
        busForm.onsubmit = async function (e) {
          e.preventDefault();
          const name = $("busName").value.trim();
          const busFrom = $("busFrom").value.trim();
          const busTo = $("busTo").value.trim();
          const fare = Number($("fare").value);
          if (
            !name ||
            !busFrom ||
            !busTo ||
            busFrom.toLowerCase() === busTo.toLowerCase() ||
            !Number.isInteger(fare) ||
            fare < 1
          ) {
            alert("Check the bus details.");
            return;
          }
          const payload = {
            bus_name: name,
            bus_type: $("busType").value,
            source: busFrom,
            destination: busTo,
            departure_time: $("departure").value,
            arrival_time: $("arrival").value,
            fare: fare,
            total_seats:
              editingBusId !== null
                ? Number(
                    (
                      buses.find(
                        (item) => String(item.id) === String(editingBusId),
                      ) || {}
                    ).totalSeats || 20,
                  )
                : 20,
          };
          const submitButton = $("busForm").querySelector(
            'button[type="submit"]',
          );
          submitButton.disabled = true;
          try {
            if (editingBusId !== null) {
              await adminBusRequest(
                "/rest/v1/buses?id=eq." + encodeURIComponent(editingBusId),
                {
                  method: "PATCH",
                  headers: { Prefer: "return=representation" },
                  body: JSON.stringify(payload),
                },
              );
              alert("Bus details were updated in Supabase.");
            } else {
              await adminBusRequest("/rest/v1/buses", {
                method: "POST",
                headers: { Prefer: "return=representation" },
                body: JSON.stringify(payload),
              });
              alert("The bus was added to Supabase.");
            }
            editingBusId = null;
            $("busForm").reset();
            $("busFrom").value = "Shahdol";
            $("busTo").value = "Rewa";
            submitButton.textContent = "Add Bus";
            await loadBusesFromSupabase();
            renderAdmin();
          } catch (error) {
            console.error(error);
            alert(
              "Could not save the bus: " +
                error.message +
                "\nCheck the Admin INSERT/UPDATE permissions for the buses table in Supabase.",
            );
          } finally {
            submitButton.disabled = false;
          }
        };
      /* ===============================
   STEP 6: MY BOOKINGS DASHBOARD
================================ */
      // Account booking history is loaded directly from the current Supabase booking tables.
      // Load authenticated customer bookings directly from the current Supabase tables.
      async function resolveCustomerBusDetails(ticket) {
        const details = {
          busType: ticket?.bus_type || ticket?.busType || "—",
          operatorName: ticket?.operator_name || ticket?.operatorName || "—",
        };
        try {
          const filters = [
            "select=id,operator_id,bus_name,bus_number,bus_type",
            `bus_name=eq.${encodeURIComponent(ticket?.bus_name || "")}`,
          ];
          if (ticket?.bus_number)
            filters.push(`bus_number=eq.${encodeURIComponent(ticket.bus_number)}`);
          const busResponse = await fetch(
            SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/app_buses?" + filters.join("&"),
            { headers: customerAuthHeaders() },
          );
          if (!busResponse.ok) return details;
          const busRows = await busResponse.json();
          const bus = Array.isArray(busRows) ? busRows[0] : null;
          if (!bus) return details;
          details.busType = ticket?.bus_type || ticket?.busType || bus.bus_type || "—";
          if (details.operatorName === "—" && bus.operator_id) {
            const operatorResponse = await fetch(
              SUPABASE_URL.replace(/\/$/, "") +
                `/rest/v1/app_operators?select=operator_name&id=eq.${encodeURIComponent(bus.operator_id)}`,
              { headers: customerAuthHeaders() },
            );
            if (operatorResponse.ok) {
              const operatorRows = await operatorResponse.json();
              details.operatorName = operatorRows?.[0]?.operator_name || "—";
            }
          }
        } catch (error) {
          console.warn("Could not load customer ticket bus details:", error);
        }
        return details;
      }
      async function mapWithConcurrency(items, limit, mapper) {
        const results = new Array(items.length);
        let nextIndex = 0;
        async function worker() {
          while (true) {
            const index = nextIndex++;
            if (index >= items.length) return;
            try {
              results[index] = { value: await mapper(items[index], index) };
            } catch (error) {
              results[index] = { error };
            }
          }
        }
        await Promise.all(
          Array.from(
            { length: Math.min(Math.max(1, limit), items.length) },
            worker,
          ),
        );
        return results;
      }
      let customerBookingDisplayLimit = 25;
      async function rendercurrentAccountBookings() {
        const container = $("myBookingsList");
        const stats = $("bookingStats");
        const session = readDemoAuthSession();
        if (!container || !session?.userId || !session?.access_token) return;
        container.replaceChildren();
        if (stats) stats.replaceChildren();
        const heading = document.createElement("h3");
        heading.textContent = "My Bookings";
        container.appendChild(heading);
        const wrap = document.createElement("div");
        wrap.className = "data-table-wrap";
        container.appendChild(wrap);
        try {
          const url =
            SUPABASE_URL.replace(/\/$/, "") +
            "/rest/v1/app_bookings?select=pnr,status,payment_status,payment_method,created_at,passenger_details&customer_user_id=eq." +
            encodeURIComponent(session.userId) +
            "&order=created_at.desc&limit=" +
            encodeURIComponent(customerBookingDisplayLimit);
          const response = await fetch(url, { headers: customerAuthHeaders() });
          const raw = await response.text();
          let rows;
          try {
            rows = raw ? JSON.parse(raw) : [];
          } catch {
            rows = [];
          }
          if (!response.ok)
            throw new Error(
              rows?.message || rows?.details || String(raw || response.status),
            );
          if (!Array.isArray(rows) || !rows.length) {
            wrap.textContent = "There are no bookings for this account yet.";
            return;
          }
          const table = document.createElement("table");
          table.className = "data-table";
          const thead = document.createElement("thead"),
            hr = document.createElement("tr");
          [
            "Booking Date",
            "PNR",
            "Status",
            "Bus No.",
            "Journey Date",
            "Route",
            "Seat No.",
            "Passengers",
            "Total Fare",
            "Action",
          ].forEach((label) => {
            const th = document.createElement("th");
            th.textContent = label;
            hr.appendChild(th);
          });
          thead.appendChild(hr);
          table.appendChild(thead);
          const tbody = document.createElement("tbody");
          let confirmed = 0,
            cancelled = 0;
          const ticketLookups = await mapWithConcurrency(rows, 6, (row) =>
            supabaseRpc("app_lookup_booking", { p_pnr: row.pnr }),
          );
          for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
            const row = rows[rowIndex];
            const tr = document.createElement("tr");
            try {
              if (ticketLookups[rowIndex]?.error)
                throw ticketLookups[rowIndex].error;
              const ticketData = ticketLookups[rowIndex]?.value;
              const item = Array.isArray(ticketData)
                ? ticketData[0]
                : ticketData;
              if (!item?.booking_pnr)
                throw new Error("Ticket details not available");
              const status = statusOf({
                status: item.booking_status || row.status || "unknown",
                journey_date: item.journey_date,
              });
              if (status === "confirmed") confirmed++;
              else if (status === "cancelled") cancelled++;
              const passengers = Array.isArray(row.passenger_details)
                ? row.passenger_details
                : [];
              const bookingCreatedAt = row.created_at || item.created_at || "";
              const values = [
                bookingCreatedAt
                  ? new Date(bookingCreatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
                  : "—",
                item.booking_pnr,
                status,
                item.bus_number || item.busNumber || "—",
                item.journey_date || "—",
                (item.boarding_name || "—") +
                  " → " +
                  (item.dropping_name || "—"),
                seatLabelsForBooking(item).join(", ") || "—",
                passengers.map((p) => p.name || "—").join(", ") || "—",
                money(item.total_fare),
              ];
              values.forEach((value, i) => {
                const td = document.createElement("td");
                td.textContent = String(value);
                if (i === 0) td.dataset.sortValue = bookingCreatedAt;
                if (i === 2) {
                  const pill = document.createElement("span");
                  pill.className = "status-pill";
                  pill.textContent = String(value);
                  td.replaceChildren(pill);
                }
                tr.appendChild(td);
              });
              const action = document.createElement("td");
              action.className = "action-cell";
              const view = document.createElement("button");
              view.type = "button";
              view.className = "row-action is-view";
              view.classList.add("is-view");
              view.textContent = "View Ticket";
              view.onclick = async () => {
                view.disabled = true;
                view.textContent = "Loading…";
                const busDetails = await resolveCustomerBusDetails(item);
                const booking = {
                  id: item.booking_pnr,
                  status: item.booking_status || row.status,
                  bus: item.bus_name,
                  busType: busDetails.busType,
                  busNumber: item.bus_number,
                  operatorName: busDetails.operatorName,
                  from: item.boarding_name,
                  to: item.dropping_name,
                  date: item.journey_date,
                  seats: item.seats || [],
                  total: item.total_fare,
                  people: item.passenger_details || row.passenger_details || [],
                  createdAt: item.created_at || row.created_at,
                  paymentMethod: row.payment_method || item.payment_method || "unknown",
                  paymentStatus: row.payment_status || "pending",
                  departureTime: item.boarding_time,
                  boardingTime: item.boarding_time,
                  droppingTime: item.dropping_time,
                  cancelledAt: item.cancelled_at
                };
                saveTicketReturnPosition();
                renderTicket(booking);
                $("ticketPanel").hidden = false;
                $("ticketPanel").scrollTop = 0;
                view.disabled = false;
                view.textContent = "View Ticket";
              };
              action.appendChild(view);
              if (status === "confirmed") {
                const cancel = document.createElement("button");
                cancel.type = "button";
                cancel.className = "row-action danger";
                cancel.textContent = "Cancel";
                cancel.onclick = async () => {
                  if (
                    !confirm(
                      "Do you really want to cancel the booking with PNR " +
                      item.booking_pnr + " ?",
                    )
                  )
                    return;
                  cancel.disabled = true;
                  try {
                    const r = await fetch(
                      SUPABASE_URL.replace(/\/$/, "") +
                        "/rest/v1/rpc/app_cancel_my_booking",
                      {
                        method: "POST",
                        headers: customerAuthHeaders(),
                        body: JSON.stringify({ p_pnr: item.booking_pnr }),
                      },
                    );
                    const t = await r.text();
                    let result;
                    try {
                      result = t ? JSON.parse(t) : null;
                    } catch {
                      result = t;
                    }
                    if (!r.ok)
                      throw new Error(
                        result?.message ||
                          result?.details ||
                          String(result || r.status),
                      );
                    alert(
                      "Booking cancelled. PNR: " +
                        (Array.isArray(result)
                          ? result[0]?.booking_pnr
                          : item.booking_pnr),
                    );
                    await rendercurrentAccountBookings();
                  } catch (err) {
                    alert("Cancellation failed: " + err.message);
                    cancel.disabled = false;
                  }
                };
                action.appendChild(cancel);
              }
              tr.appendChild(action);
            } catch (err) {
              const td = document.createElement("td");
              td.colSpan = 10;
              td.textContent =
                "PNR " + row.pnr + " could not be loaded: " + err.message;
              tr.appendChild(td);
            }
            tbody.appendChild(tr);
          }
          table.appendChild(tbody);
          wrap.appendChild(table);
          if (rows.length >= customerBookingDisplayLimit) {
            const loadMore = document.createElement("button");
            loadMore.type = "button";
            loadMore.className = "data-table-load-more";
            loadMore.textContent = "Load Older Bookings";
            loadMore.onclick = async () => {
              customerBookingDisplayLimit += 25;
              await rendercurrentAccountBookings();
            };
            wrap.appendChild(loadMore);
          }
          if (stats) {
            const paid = rows.filter((r) => String(r.payment_status || "").toLowerCase() === "paid").length;
            const pending = rows.filter((r) =>
              String(r.status || "").toLowerCase() === "confirmed" &&
              String(r.payment_status || "").toLowerCase() !== "paid"
            ).length;
            [
              ["Bookings Shown", rows.length],
              ["Confirmed", confirmed],
              ["Cancelled", cancelled],
              ["Paid", paid],
              ["Pending", pending],
            ].forEach(([label, value]) => {
              const card = document.createElement("div");
              card.className = "customer-stat-card";
              const caption = document.createElement("span");
              caption.textContent = label;
              const number = document.createElement("strong");
              number.textContent = String(value);
              card.append(caption, number);
              stats.appendChild(card);
            });
          }
        } catch (err) {
          wrap.textContent = "Could not load booking history: " + err.message;
        }
      }

      async function loadAdminNotifications() {
        const container = $("adminNotifications");
        const unreadCount = $("unreadNotificationCount");
        const filter = $("notificationFilter");

        if (!container) return;

        container.dataset.state = "loading";
        container.textContent = "Loading notifications...";

        try {
          const rows = await adminBusRequest(
            "/rest/v1/admin_notifications?select=id,event_type,pnr,message,created_at,is_read&order=created_at.desc&limit=100",
          );

          const unreadRows = await adminBusRequest(
            "/rest/v1/admin_notifications?select=id&is_read=eq.false",
          );

          const unreadTotal = Array.isArray(unreadRows)
            ? unreadRows.length
            : 0;

          if (unreadCount) {
            unreadCount.textContent = unreadTotal;
          }

          const notificationBadge = $("adminNotificationBadge");

          if (notificationBadge) {
            notificationBadge.textContent =
              unreadTotal > 99 ? "99+" : unreadTotal;

            notificationBadge.hidden = unreadTotal === 0;
          }

          const renderNotifications = () => {
            container.replaceChildren();
            container.dataset.state = "loaded";

            const selectedFilter = filter ? filter.value : "all";

            const filteredRows = rows.filter((row) => {
              return (
                selectedFilter === "all" ||
                row.event_type === selectedFilter
              );
            });

            if (!filteredRows.length) {
              const empty = document.createElement("div");
              empty.className = "admin-notification-empty";
              addText("span", "✓", empty);
              addText("strong", "You’re all caught up", empty);
              addText("p", "There are no notifications for this filter.", empty);
              container.appendChild(empty);
              return;
            }

            filteredRows.forEach((row) => {
              const item = document.createElement("article");
              item.className = "admin-notification-item " + (row.is_read ? "is-read" : "is-unread");
              const heading = document.createElement("div"); heading.className = "admin-notification-item__heading";
              const kind = addText("span", String(row.event_type || "update").replace(/_/g, " "), heading);
              kind.className = "admin-notification-kind kind-" + String(row.event_type || "update").replace(/[^a-z0-9_-]/gi, "").toLowerCase();
              const time = document.createElement("time");
              if (row.created_at) { time.dateTime = row.created_at; time.textContent = new Date(row.created_at).toLocaleString("en-IN"); }
              heading.appendChild(time);
              item.appendChild(heading);
              addText("p", row.message || (row.pnr ? "Booking PNR: " + row.pnr : "Booking activity updated."), item).className = "admin-notification-message";
              const footer = document.createElement("div"); footer.className = "admin-notification-item__footer";
              if (row.pnr) addText("span", "PNR " + row.pnr, footer).className = "admin-notification-pnr";
              if (row.is_read) {
                addText("span", "✓ Read", footer).className = "admin-notification-read-state";
              } else {
                const readButton = document.createElement("button");
                readButton.type = "button";
                readButton.className = "notification-read-button";
                readButton.setAttribute("aria-label", "Mark notification as read");
                readButton.title = "Mark as read";
                readButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m5 12 4 4L19 6"/></svg><span>Mark read</span>';
                footer.appendChild(readButton);

                readButton.onclick = async () => {
                  readButton.disabled = true;
                  readButton.setAttribute("aria-busy", "true");

                  try {
                    await adminBusRequest(
                      "/rest/v1/admin_notifications?id=eq." +
                        encodeURIComponent(row.id),
                      {
                        method: "PATCH",
                        headers: {
                          Prefer: "return=minimal",
                        },
                        body: JSON.stringify({
                          is_read: true,
                        }),
                      },
                    );

                    await loadAdminNotifications();
                  } catch (error) {
                    alert("Could not update the notification: " + error.message);
                    readButton.disabled = false;
                    readButton.removeAttribute("aria-busy");
                  }
                };
              }
              item.appendChild(footer);
              container.appendChild(item);
            });
          };

          if (filter) {
            filter.onchange = renderNotifications;
          }

          renderNotifications();
        } catch (error) {
          container.dataset.state = "error";
          container.textContent =
            "Could not load notifications: " +
            error.message +
            ". Check your Supabase notification settings.";
        }
      }

      function renderBookingReports(rows) {
        const container = $("adminBookingReports");
        if (!container) return;
        container.replaceChildren();
        const period = $("bookingReportPeriod")?.value || "month";
        const now = new Date();
        const start = new Date(now);
        if (period === "today") start.setHours(0, 0, 0, 0);
        else if (period === "week") start.setDate(start.getDate() - 6);
        else start.setDate(1);
        if (period !== "today") start.setHours(0, 0, 0, 0);
        const selected = rows.filter((row) => {
          const created = row.created_at ? new Date(row.created_at) : null;
          return (
            created &&
            !Number.isNaN(created.getTime()) &&
            created >= start &&
            created <= now
          );
        });
        const confirmed = selected.filter((r) => r.status === "confirmed");
        const cancelled = selected.filter((r) => r.status === "cancelled");
        const paid = confirmed.filter((r) => r.payment_status === "paid");
        const pending = confirmed.filter((r) => r.payment_status === "pending");
        const refunded = selected.filter(
          (r) => r.payment_status === "refunded",
        );
        const sum = (list) =>
          list.reduce(
            (total, r) => total + Number(r.fare ?? r.total_fare ?? 0),
            0,
          );
        const metrics = [
          ["Total bookings", selected.length, "neutral"],
          ["Confirmed tickets", confirmed.length, "positive"],
          ["Cancelled tickets", cancelled.length, "danger"],
          ["Booked fare", money(sum(confirmed)), "neutral"],
          ["Collected", money(sum(paid)), "positive"],
          ["Pending payment", money(sum(pending)), "warning"],
          ["Refunded", money(sum(refunded)), "muted"],
        ];
        metrics.forEach(([label, value, tone]) => {
          const card = document.createElement("div");
          card.className = "report-metric report-metric--" + tone;
          addText("span", label, card);
          addText("strong", value, card);
          container.appendChild(card);
        });
        const periodLabel =
          period === "today"
            ? "Today"
            : period === "week"
              ? "Last 7 Days"
              : "This Month";
        const note = document.createElement("p");
        note.className = "admin-report-note";
        note.textContent =
          periodLabel +
          " | The report is based on booking creation date. Collection includes confirmed and paid tickets only.";
        container.appendChild(note);
      }

      const reportPeriodSelect = $("bookingReportPeriod");
      const refreshReportsButton = $("refreshBookingReportsBtn");
      let latestAdminReportRows = [];
      let allAdminReportRows = null;
      let adminBookingDisplayLimit = 10;
      let adminBookingsTotalCount = null;
      let adminBookingsPageSize = 10;
      let adminBookingsPageIndex = 0;
      let adminBookingsSearchTerm = "";
      let adminBookingsAllLoaded = false;
      let adminBookingsSearchLoadPending = false;
      async function loadAdminReportRows() {
        return adminBusRequest(
          "/rest/v1/app_bookings?select=id,status,payment_status,created_at,fare,seats&order=created_at.desc",
        );
      }
      if (reportPeriodSelect)
        reportPeriodSelect.addEventListener("change", () =>
          renderBookingReports(allAdminReportRows || []),
        );
      if (refreshReportsButton)
        refreshReportsButton.addEventListener("click", async () => {
          refreshReportsButton.disabled = true;
          try {
            allAdminReportRows = await loadAdminReportRows();
            renderBookingReports(allAdminReportRows);
          } catch (error) {
            $("adminBookingReports").textContent =
              "Could not load the report: " + error.message;
          } finally {
            refreshReportsButton.disabled = false;
          }
        });
        
        // ===============================
        // ADMIN: MANAGE BUSES & BOOKINGS
        // ===============================
      function renderAdmin() {
        startAdminNotificationRealtime().catch((error) =>
          console.warn("Admin notification Realtime setup failed:", error),
        );
        loadAdminNotifications();
        const busContainer = $("adminBuses");
        const bookingContainer = $("adminBookings");
        if (busContainer) {
          busContainer.replaceChildren();
          busContainer.hidden = true;
        }
        const legacyBusForm = $("busForm");
        if (legacyBusForm) legacyBusForm.hidden = true;
        bookingContainer.replaceChildren();
        /* Bus management uses the app_buses table. */
        if (false)
          buses.forEach((b) => {
            const card = document.createElement("div");
            card.className = "bus";
            addText("h3", b.name, card);
            addText(
              "p",
              b.from +
                " → " +
                b.to +
                " | " +
                b.type +
                " | " +
                b.departure +
                "–" +
                b.arrival +
                " | " +
                money(b.fare),
              card,
            );
            const editButton = addText("button", "Edit Bus", card);
            editButton.type = "button";
            editButton.onclick = function () {
              editingBusId = b.id;
              $("busName").value = b.name || "";
              $("busType").value = b.type || "AC Seater";
              $("busFrom").value = b.from || "";
              $("busTo").value = b.to || "";
              $("departure").value =
                b.departure === "--:--" ? "" : b.departure || "";
              $("arrival").value = b.arrival === "--:--" ? "" : b.arrival || "";
              $("fare").value = Number(b.fare || 0);
              $("busForm").querySelector('button[type="submit"]').textContent =
                "Update Bus";
              $("busForm").scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            };
            const deleteButton = addText("button", "Delete Bus", card);
            deleteButton.className = "danger";
            deleteButton.type = "button";
            deleteButton.onclick = async function () {
              if (
                !confirm(
                  "Delete this bus from Supabase? Its booking history will remain, but this may affect future bookings.",
                )
              )
                return;
              deleteButton.disabled = true;
              try {
                await adminBusRequest(
                  "/rest/v1/buses?id=eq." + encodeURIComponent(b.id),
                  { method: "DELETE" },
                );
                if (String(editingBusId) === String(b.id)) {
                  editingBusId = null;
                  $("busForm").reset();
                  $("busForm").querySelector(
                    'button[type="submit"]',
                  ).textContent = "Add Bus";
                }
                await loadBusesFromSupabase();
                renderAdmin();
              } catch (error) {
                console.error(error);
                alert(
                  "Could not delete the bus: " +
                    error.message +
                    "\nIf this bus has bookings, a database foreign-key constraint may prevent deletion.",
                );
                deleteButton.disabled = false;
              }
            };
            busContainer.appendChild(card);
          });
        bookingContainer.textContent = "Loading bookings from Supabase...";
        loadAdminBookingsFromSupabase(adminBookingDisplayLimit)
          .then(function (remoteBookings) {
            remoteBookings = [...remoteBookings].sort((a, b) =>
              new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
            );
            latestAdminReportRows = remoteBookings;
            bookingContainer.replaceChildren();
            const totalActive = remoteBookings.filter(
              (b) => b.status === "confirmed",
            ).length;
            const summary = document.createElement("div");
            summary.className = "admin-bookings-summary";
            addText("strong", remoteBookings.length + " bookings loaded", summary);
            addText("span", totalActive + " confirmed", summary);
            addText("span", "Showing newest first", summary);
            bookingContainer.appendChild(summary);
            if (!remoteBookings.length) {
              const empty = document.createElement("div"); empty.className = "admin-bookings-empty";
              addText("strong", "No bookings yet", empty);
              addText("p", "Customer bookings will appear here when tickets are purchased.", empty);
              bookingContainer.appendChild(empty);
              return;
            }

            const searchWrap = document.createElement("div");
            searchWrap.className = "admin-data-search-toolbar admin-bookings-toolbar";

            const bookingSearch = document.createElement("input");
            bookingSearch.type = "search";
            bookingSearch.placeholder = "Search PNR, customer, mobile or route";
            bookingSearch.className = "admin-data-search admin-bookings-search";
            bookingSearch.setAttribute("aria-label", "Search bookings by PNR, customer, bus or route");
            bookingSearch.value = adminBookingsSearchTerm;

            const bookingPageSize = document.createElement("select");
            bookingPageSize.className = "admin-data-page-size";
            bookingPageSize.setAttribute("aria-label", "Bookings per page");
            [10, 25, 50, 100].forEach((size) => {
              const option = document.createElement("option");
              option.value = String(size);
              option.textContent = size + " rows";
              bookingPageSize.appendChild(option);
            });
            bookingPageSize.value = String(adminBookingsPageSize);

            const searchInfo = document.createElement("small");
            searchInfo.className = "admin-data-search-info admin-bookings-search-info";
            const pageControlGroup = document.createElement("div");
            pageControlGroup.className = "admin-data-page-control-group";
            pageControlGroup.append(searchInfo, bookingPageSize);

            searchWrap.append(bookingSearch, pageControlGroup);
            bookingContainer.appendChild(searchWrap);

            const tableWrap = document.createElement("div");
            tableWrap.className = "data-table-wrap";
            const table = document.createElement("table");
            table.className = "data-table";
            const thead = document.createElement("thead"),
              head = document.createElement("tr");
            [
              "Booking Date",
              "PNR",
              "Customer",
              "Mobile",
              "Bus",
              "Route",
              "Journey Date",
              "Fare",
              "Payment",
              "Booking Status",
              "Action",
            ].forEach((label) => {
              const th = document.createElement("th");
              th.textContent = label;
              head.appendChild(th);
            });
            thead.appendChild(head);
            table.appendChild(thead);
            const tbody = document.createElement("tbody");
            remoteBookings.forEach(function (row) {
              const ticket = row._ticket_details || {};
              const booking = adminBookingToTicket(row, ticket || {});
              const tr = document.createElement("tr");
              tr.dataset.search = [
                booking.id,
                booking.busId,
                booking.customerName,
                booking.customerPhone,
                booking.busNumber,
                booking.from,
                booking.to,
                booking.date,
              ]
                .join(" ")
                .toLowerCase();
              const values = [
                row.created_at
                  ? new Date(row.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
                  : "—",
                booking.id,
                booking.customerName || "—",
                booking.customerPhone || "—",
                booking.busNumber || "—",
                booking.from + " → " + booking.to,
                booking.date,
                money(booking.total),
                paymentMethodLabel(row.payment_method) +
                  " / " +
                  paymentStatusLabel(row.payment_status),
                String(row.status || "unknown").toUpperCase(),
              ];
              values.forEach((value, i) => {
                const td = document.createElement("td");
                td.textContent = String(value);
                if (i === 0) td.dataset.sortValue = row.created_at || "";
                if (i === 9) {
                  const pill = document.createElement("span");
                  const statusClass = String(row.status || "unknown").toLowerCase().replace(/[^a-z0-9_-]/g, "-");
                  pill.className = "status-pill booking-status-pill is-" + statusClass;
                  pill.textContent = String(value);
                  td.replaceChildren(pill);
                }
                tr.appendChild(td);
              });
              const action = document.createElement("td");
              action.className = "action-cell";
              const viewButton = document.createElement("button");
              viewButton.type = "button";
              viewButton.className = "row-action is-view";
              viewButton.textContent = "View Ticket";
              viewButton.onclick = () => openAdminTicket(booking, false);
              action.appendChild(viewButton);
              const printButton = document.createElement("button");
              printButton.type = "button";
              printButton.className = "row-action is-view";
              printButton.textContent = "Print";
              printButton.onclick = () => openAdminTicket(booking, true);
              action.appendChild(printButton);
              tr.appendChild(action);
              tbody.appendChild(tr);
              Array.from(tbody.rows)
                .sort((a, b) =>
                  new Date(b.cells[0]?.dataset.sortValue || 0).getTime() -
                  new Date(a.cells[0]?.dataset.sortValue || 0).getTime()
                )
                .forEach((sortedRow) => tbody.appendChild(sortedRow));
            });
            const controls = document.createElement("div");
            controls.className = "admin-table-pagination admin-bookings-pagination";
            const previousPage = document.createElement("button");
            previousPage.type = "button";
            previousPage.textContent = "Previous";
            const pageInfo = document.createElement("span");
            const nextPage = document.createElement("button");
            nextPage.type = "button";
            nextPage.textContent = "Next";
            controls.append(previousPage, pageInfo, nextPage);
            const applyBookingPage = () => {
              const query = bookingSearch.value.trim().toLowerCase();
              const allRows = [...tbody.querySelectorAll("tr")];
              const matches = allRows.filter((tr) => !query || tr.dataset.search.includes(query));
              const availableCount = !adminBookingsSearchTerm && Number.isFinite(adminBookingsTotalCount)
                ? adminBookingsTotalCount
                : matches.length;
              const pageCount = Math.max(1, Math.ceil(availableCount / adminBookingsPageSize));
              adminBookingsPageIndex = Math.min(adminBookingsPageIndex, pageCount - 1);
              const start = adminBookingsPageIndex * adminBookingsPageSize;
              const pageRows = new Set(matches.slice(start, start + adminBookingsPageSize));
              allRows.forEach((tr) => { tr.hidden = !pageRows.has(tr); });
              const end = Math.min(start + adminBookingsPageSize, availableCount);
              searchInfo.textContent = availableCount
                ? `Showing ${start + 1}–${end} of ${availableCount}${adminBookingsAllLoaded || adminBookingsSearchTerm ? "" : " total"} booking(s).`
                : query ? "No bookings match this search." : "No bookings to show.";
              pageInfo.textContent = `Page ${adminBookingsPageIndex + 1} of ${pageCount}`;
              previousPage.disabled = adminBookingsPageIndex === 0;
              const hasMoreBookings = !adminBookingsAllLoaded && (
                Number.isFinite(adminBookingsTotalCount)
                  ? remoteBookings.length < adminBookingsTotalCount
                  : remoteBookings.length >= adminBookingDisplayLimit
              );
              nextPage.disabled = start + adminBookingsPageSize >= matches.length && !hasMoreBookings;
            };
            bookingSearch.addEventListener("input", function () {
              adminBookingsSearchTerm = bookingSearch.value.trim();
              adminBookingsPageIndex = 0;
              applyBookingPage();
              if (adminBookingsSearchTerm && !adminBookingsAllLoaded && !adminBookingsSearchLoadPending) {
                adminBookingsSearchLoadPending = true;
                searchInfo.textContent = "Loading all bookings for search…";
                adminBusRequest("/rest/v1/app_bookings?select=id", {
                  method: "HEAD",
                  includeHeaders: true,
                  headers: { Prefer: "count=exact", Range: "0-0", "Range-Unit": "items" },
                }).then((result) => {
                  const count = Number(result.headers.get("content-range")?.split("/").pop());
                  if (!Number.isFinite(count)) throw new Error("Could not determine the total booking count.");
                  adminBookingsTotalCount = count;
                  adminBookingsAllLoaded = true;
                  if (count > adminBookingDisplayLimit) {
                    adminBookingDisplayLimit = count;
                    renderAdmin();
                  } else {
                    applyBookingPage();
                  }
                }).catch((error) => {
                  searchInfo.textContent = "Could not load all bookings for search: " + error.message;
                }).finally(() => { adminBookingsSearchLoadPending = false; });
              }
            });
            bookingPageSize.addEventListener("change", () => {
              adminBookingsPageSize = Number(bookingPageSize.value) || 10;
              adminBookingsPageIndex = 0;
              if (remoteBookings.length >= adminBookingDisplayLimit && adminBookingDisplayLimit < adminBookingsPageSize) {
                adminBookingDisplayLimit = adminBookingsPageSize;
                renderAdmin();
              } else applyBookingPage();
            });
            previousPage.addEventListener("click", () => {
              adminBookingsPageIndex = Math.max(0, adminBookingsPageIndex - 1);
              applyBookingPage();
            });
            nextPage.addEventListener("click", () => {
              adminBookingsPageIndex += 1;
              const needed = (adminBookingsPageIndex + 1) * adminBookingsPageSize;
              if (needed > remoteBookings.length && remoteBookings.length >= adminBookingDisplayLimit) {
                adminBookingDisplayLimit = needed;
                renderAdmin();
              } else applyBookingPage();
            });
            table.appendChild(tbody);
            tableWrap.appendChild(table);
            bookingContainer.appendChild(tableWrap);
            applyBookingPage();
            bookingContainer.appendChild(controls);
          })
          .catch(function (error) {
            bookingContainer.replaceChildren();
            addText(
              "p",
              "Could not load bookings from Supabase: " + error.message,
              bookingContainer,
            );
            addText(
              "p",
              "Check the SQL policies and Admin login setup.",
              bookingContainer,
            );
          });
      }
      /* ===============================
   STEP 7B: DATA EXPORT & BACKUP
================================ */
      // Download helper
      function downloadFile(filename, content, type) {
        const blob = new Blob([content], {
          type: type,
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(function () {
          URL.revokeObjectURL(url);
        }, 1000);
      }
      // CSV cell formatting
      function csvCell(value) {
        let text = String(value ?? "");
        // Prevent spreadsheet formula injection.
        if (/^[\s]*[=+\-@]/.test(text)) {
          text = "'" + text;
        }
        return '"' + text.replace(/"/g, '""') + '"';
      }
      
      // Export bookings as CSV
      $("exportBookingsBtn").onclick = async function () {
        const button = $("exportBookingsBtn");
        const originalText = button.textContent;
        button.disabled = true;
        button.textContent = "Preparing export...";
        try {
          const exportRows = [];
          const pageSize = 50;
          let offset = 0;
          let page;
          do {
            page = await loadAdminBookingsFromSupabase(pageSize, offset);
            exportRows.push(...page);
            offset += page.length;
          } while (page.length === pageSize);
          if (!exportRows.length) {
            alert("There are no bookings to export.");
            return;
          }

          const headers = [
          "PNR",
          "Status",
          "Bus",
          "From",
          "To",
          "Journey Date",
          "Seats",
          "Passenger Names",
          "Passenger Ages",
          "Passenger Mobile Numbers",
          "Total Fare",
          "Booking Created At",
          "Cancelled At",
          ];

          const rows = exportRows.map(function (b) {
            const people = b.passenger_details || b.people || [];

            return [
              b.pnr || b.id || "",
              String(b.status || "").toUpperCase(),
              b.bus_number || b.bus_name || b.bus || "",
              b.source || b.boarding_name_snapshot || b.from || "",
              b.destination || b.dropping_name_snapshot || b.to || "",
              b.journey_date || b.date || "",
              seatLabelsForBooking(b).join(", "),
              people.map((p) => p.name || "").join(", "),
              people.map((p) => p.age || "").join(", "),
              people.map((p) => p.phone || "").join(", "),
              b.total_fare ?? b.fare ?? b.total ?? "",
              b.created_at || b.createdAt || "",
              b.cancelled_at || b.cancelledAt || "",
            ];
          });

          const csv =
            "\uFEFF" +
            [headers, ...rows]
              .map((row) => row.map(csvCell).join(","))
              .join("\r\n");

          downloadFile(
            "bustrip-bookings-" + today() + ".csv",
            csv,
            "text/csv;charset=utf-8;",
          );

          alert("Bookings CSV download started.");
        } catch (error) {
          alert("Could not export bookings: " + error.message);
        } finally {
          button.disabled = false;
          button.textContent = originalText;
        }
      };

      const restoreFileInput = $("restoreBackupFile");
      const backupFileName = $("backupFileName");

      if (restoreFileInput && backupFileName) {
        restoreFileInput.addEventListener("change", function () {
          backupFileName.textContent =
            this.files.length > 0
              ? this.files[0].name
              : "No file selected";
        });
      }

      // current Supabase: Complete JSON Backup
      $("backupDataBtn").onclick = async function () {
        const button = $("backupDataBtn");

        const backupTables = [
          "app_operators",
          "app_buses",
          "app_routes",
          "app_route_stops",
          "app_route_pair_fares",
          "app_route_segment_fares",
          "app_trips",
          "app_trip_stops",
          "app_trip_fares",
          "app_bookings",
          "app_booking_segments",
          "admin_notifications",
        ];

        if (!getAdminAccessToken()) {
          alert("Log in to the Admin Panel to create a current backup.");
          return;
        }

        if (
          !confirm(
            "Current complete data Backup will start downloading.\n\n" +
            "Keep this file secure and private.\n" +
            "This file can be used to restore your entire database.\n\n" +
            "Do you want to download the backup?",
          )
        ) {
          return;
        }

        button.disabled = true;
        const originalText = button.textContent;
        button.textContent = "Creating backup...";

        try {
          const tables = {};
          const rowCounts = {};
          const pageSize = 500;

          for (const table of backupTables) {
            const allRows = [];
            let offset = 0;

            while (true) {
              const rows = await adminBusRequest(
                "/rest/v1/" + table + "?select=*",
                {
                  method: "GET",
                  headers: {
                    Range: offset + "-" + (offset + pageSize - 1),
                    "Range-Unit": "items",
                  },
                },
              );

              if (!Array.isArray(rows)) {
                throw new Error(table + " did not return valid data.");
              }

              allRows.push(...rows);

              if (rows.length < pageSize) {
                break;
              }

              offset += pageSize;
            }

            tables[table] = allRows;
            rowCounts[table] = allRows.length;
          }

          const backup = {
            app: "BusTrip",
            exportedAt: new Date().toISOString(),
            tables: tables,
            rowCounts: rowCounts,
          };

          const json = JSON.stringify(backup, null, 2);

          downloadFile(
            "bustrip-backup-" + today() + ".json",
            json,
            "application/json;charset=utf-8;",
          );

          const totalRows = Object.values(rowCounts).reduce(
            (total, count) => total + count,
            0,
          );

          alert(
            "Current backup download started!\n\n" +
              "Total tables: " +
              backupTables.length +
              "\n" +
              "Total records: " +
              totalRows,
          );
        } catch (error) {
          console.error("Current Backup failed:", error);
          alert(
            "Could not create the current backup.\n\n" +
              error.message +
              "\n\nNo partial backup downloaded.",
          );
        } finally {
          button.disabled = false;
          button.textContent = originalText;
        }
      };

      /* ===============================
        STEP 8: current ADD-ONLY RESTORE
      ================================ */

      function validatecurrentBackup(data) {
        if (
          !data ||
          (data.app !== "BusTrip" && data.app !== "Book My Seat" && data.app !== "Apni Bus Booking") ||
          !data.tables ||
          typeof data.tables !== "object"
        ) {
          return "Select a valid current backup file.";
        }

        const requiredTables = [
          "app_operators",
          "app_buses",
          "app_routes",
          "app_route_stops",
          "app_route_pair_fares",
          "app_route_segment_fares",
          "app_trips",
          "app_trip_stops",
          "app_trip_fares",
          "app_bookings",
          "app_booking_segments",
        ];

        if (!data.rowCounts || typeof data.rowCounts !== "object") {
          return "Backup row counts are missing or invalid.";
        }

        for (const table of requiredTables) {
          if (!Array.isArray(data.tables[table])) {
            return "In the backup, " + table + " has missing or invalid data.";
          }

          if (
            !Number.isInteger(data.rowCounts[table]) ||
            data.rowCounts[table] !== data.tables[table].length
          ) {
            return (
              table + " row counts do not match the actual records."
            );
          }

          for (const row of data.tables[table]) {
            if (!row || typeof row !== "object" || Array.isArray(row)) {
              return table + " contains an invalid record.";
            }

            if (typeof row.id !== "string" || !row.id.trim()) {
              return table + " contains an invalid record ID.";
            }
          }
        }

        for (const booking of data.tables.app_bookings) {
          if (typeof booking.pnr !== "string" || !booking.pnr.trim()) {
            return "The backup contains an invalid booking PNR.";
          }
        }

        return "";
      }

      $("restoreBackupBtn").onclick = async function () {
        const fileInput = $("restoreBackupFile");
        const message = $("restoreMessage");
        const button = $("restoreBackupBtn");
        const file = fileInput.files[0];

        message.textContent = "";

        if (!getAdminAccessToken()) {
          message.textContent = "Please log in as an Admin first.";
          return;
        }

        if (!file) {
          message.textContent = "Please choose a JSON backup file first.";
          return;
        }

        if (!file.name.toLowerCase().endsWith(".json")) {
          message.textContent = "Select a .json backup file.";
          return;
        }

        let data;

        try {
          data = JSON.parse(await file.text());
        } catch {
          message.textContent = "The file could not be read or contains invalid JSON.";
          return;
        }

        const validationError = validatecurrentBackup(data);

        if (validationError) {
          message.textContent = validationError;
          return;
        }

        if (typeof data.exportedAt !== "string" || !data.exportedAt.trim()) {
          message.textContent = "The backup date is missing.";
          return;
        }

        const backupDate = new Date(data.exportedAt);

        if (Number.isNaN(backupDate.getTime())) {
          message.textContent = "The backup date is invalid.";
          return;
        }

        const restoreOrder = [
          "app_operators",
          "app_buses",
          "app_routes",
          "app_route_stops",
          "app_route_pair_fares",
          "app_route_segment_fares",
          "app_trips",
          "app_trip_stops",
          "app_trip_fares",
          "app_bookings",
          "app_booking_segments",
        ];

        const totalRecords = restoreOrder.reduce(
          (sum, table) => sum + data.tables[table].length,
          0,
        );

        if (totalRecords === 0) {
          message.textContent =
            "There is no data to restore from this backup.";
          return;
        }

        const confirmed = confirm(
          "ADD-ONLY RESTORE\n\n" +
            "Total records: " +
            totalRecords +
            "\n\n" +
            "IMPORTANT:\n" +
            "1. Existing records will not be deleted.\n" +
            "2. Existing records will not be updated.\n" +
            "3. Only new records will be inserted.\n" +
            "4. Duplicate records will be skipped.\n" +
            "5. Original IDs aur PNR preserve rahenge.\n\n" +
            "Do you want to start the restore?",
        );

        if (!confirmed) {
          message.textContent = "Restore cancelled.";
          return;
        }

        button.disabled = true;

        let inserted = 0;
        let skipped = 0;
        let failed = 0;
        let processed = 0;
        const errors = [];

        try {
          for (const table of restoreOrder) {
            const rows = data.tables[table];
            for (let start = 0; start < rows.length; start += 100) {
              const chunk = rows.slice(start, start + 100);
              message.textContent =
                "Restore in progress: " +
                table +
                "\nProcessed: " +
                processed +
                " / " +
                totalRecords;
              try {
                // STEP 1: Check existing IDs in Supabase
                const idFilter = chunk
                  .map((row) => encodeURIComponent(row.id))
                  .join(",");

                const existingRows = await adminBusRequest(
                  "/rest/v1/" + table + "?select=id&id=in.(" + idFilter + ")",
                );

                const existingIds = new Set(existingRows.map((row) => row.id));

                // STEP 2: Keep only new records
                const newRows = chunk.filter((row) => !existingIds.has(row.id));

                skipped += chunk.length - newRows.length;

                // STEP 3: Insert new records
                if (newRows.length > 0) {
                  try {
                    const result = await adminBusRequest(
                      "/rest/v1/" + table + "?on_conflict=id",
                      {
                        method: "POST",
                        headers: {
                          Prefer:
                            "resolution=ignore-duplicates,return=representation",
                        },
                        body: JSON.stringify(newRows),
                      },
                    );

                    const insertedNow = Array.isArray(result)
                      ? result.length
                      : 0;

                    inserted += insertedNow;
                    skipped += newRows.length - insertedNow;
                  } catch (batchError) {
                    // If the batch fails, try each record individually
                    for (const row of newRows) {
                      try {
                        const result = await adminBusRequest(
                          "/rest/v1/" + table + "?on_conflict=id",
                          {
                            method: "POST",
                            headers: {
                              Prefer:
                                "resolution=ignore-duplicates,return=representation",
                            },
                            body: JSON.stringify(row),
                          },
                        );

                        if (Array.isArray(result) && result.length > 0) {
                          inserted++;
                        } else {
                          skipped++;
                        }
                      } catch (rowError) {
                        failed++;

                        if (errors.length < 10) {
                          errors.push(
                            table +
                              ": " +
                              String(rowError?.message || rowError),
                          );
                        }
                      }
                    }
                  }
                }
              } catch (chunkError) {
                failed += chunk.length;

                if (errors.length < 10) {
                  errors.push(
                    table + ": " + String(chunkError?.message || chunkError),
                  );
                }
              }

              processed += chunk.length;
            }
          }

          message.textContent =
            "RESTORE COMPLETE\n\n" +
            "Inserted: " +
            inserted +
            "\nSkipped: " +
            skipped +
            "\nFailed: " +
            failed +
            (errors.length ? "\n\nSample errors:\n" + errors.join("\n") : "");

          if (failed === 0) {
            alert("Restore completed.");
          } else {
            alert(
              "Restore completed, but some records failed. See the Restore Message for details.",
            );
          }
        } catch (error) {
          message.textContent =
            "Error during restore:\n" +
            String(error?.message || error) +
            "\n\nInserted: " +
            inserted +
            "\nSkipped: " +
            skipped +
            "\nFailed: " +
            failed;
        } finally {
          button.disabled = false;
        }
      };
      // ===============================
      // INITIALIZE APP
      // ===============================
      renderAdmin();
      /* CUSTOMER AUTH — SUPABASE AUTH */
      (function initCustomerSupabaseAuth() {
        const SESSION_KEY = "apniBus_customer_auth_session";
        const el = (id) => document.getElementById(id);
        const authPanel = el("authPanel"),
          customerTab = el("customerTab");
        const loginForm = el("loginForm"),
          registerForm = el("registerForm");
        const authTitle = el("authTitle"),
          authMessage = el("authMessage");
        const authSwitchText = el("authSwitchText"),
          authSwitchBtn = el("authSwitchBtn");
        const logoutBtn = el("logoutBtn"),
          dashboardLogoutBtn = el("dashboardLogoutBtn");
        let registerMode = false;
        function session() {
          try {
            return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
          } catch {
            return null;
          }
        }
        function saveSession(data) {
          if (!data?.access_token || !data?.user?.id)
            throw new Error("The Supabase session token was not found.");
          if (!data.expires_at && data.expires_in)
            data.expires_at =
              Math.floor(Date.now() / 1000) + Number(data.expires_in);
          localStorage.setItem(SESSION_KEY, JSON.stringify(data));
        }
        async function authRequest(path, body, token) {
          const response = await fetch(
            SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/" + path,
            {
              method: "POST",
              headers: {
                apikey: SUPABASE_PUBLISHABLE_KEY,
                "Content-Type": "application/json",
                ...(token ? { Authorization: "Bearer " + token } : {}),
              },
              body: JSON.stringify(body || {}),
            },
          );
          const raw = await response.text();
          let data;
          try {
            data = raw ? JSON.parse(raw) : {};
          } catch {
            data = { message: raw };
          }
          if (!response.ok)
            throw new Error(
              data.msg ||
                data.message ||
                data.error_description ||
                data.error ||
                "Authentication failed",
            );
          return data;
        }
        async function refreshSessionIfNeeded() {
          const current = session();
          if (!current?.refresh_token) return current;
          const expiresAt = Number(current.expires_at || 0);
          if (expiresAt && expiresAt > Math.floor(Date.now() / 1000) + 60)
            return current;
          const fresh = await authRequest("token?grant_type=refresh_token", {
            refresh_token: current.refresh_token,
          });
          saveSession(fresh);
          return fresh;
        }
        function showMessage(message) {
          authMessage.textContent = message;
        }
        function setMode(isRegister) {
          registerMode = isRegister;
          loginForm.hidden = registerMode;
          registerForm.hidden = !registerMode;
          authTitle.textContent = registerMode
            ? "Customer Registration"
            : "Customer Login";
          authSwitchBtn.textContent = registerMode
            ? "Back to Login"
            : "Create Account";
          authSwitchText.textContent = registerMode
            ? "Already registered?"
            : "New customer?";
          showMessage(
            registerMode
              ? "Create your account."
              : "Log in with your Supabase customer account.",
          );
        }
        function refreshAuthStatus() {
          const current = session();
          if (current?.user?.email && current?.access_token) {
            showMessage("Logged in as " + current.user.email);
            logoutBtn.hidden = false;
            authSwitchBtn.hidden = true;
            authSwitchText.hidden = true;
          } else {
            showMessage("Log in or create a new customer account.");
            logoutBtn.hidden = true;
            authSwitchBtn.hidden = false;
            authSwitchText.hidden = false;
          }
        }
        function openAuth() {
          window.resetBusTripAdminWorkflow?.();
          recordAppNavigation("authPanel", "customerTab");
          [
            "searchPanel",
            "results",
            "seatPanel",
            "passengerPanel",
            "reviewPanel",
            "ticketPanel",
            "pnrPanel",
            "adminPanel",
            "adminLoginPanel",
            "dashboardPanel",
          ].forEach((id) => {
            const panel = el(id);
            if (panel) panel.hidden = true;
          });
          authPanel.hidden = false;
          setMode(false);
          refreshAuthStatus();
          // Do not force-scroll the page when the My Account tab is opened.
          // Keep the user's current scroll position while displaying the login form.
        }
        async function completeLogin(data) {
          saveSession(data);
          loginForm.reset();
          registerForm.reset();
          refreshAuthStatus();
          let resumePanel = null;
          try {
            resumePanel = sessionStorage.getItem(BOOKING_AUTH_RETURN_KEY);
            sessionStorage.removeItem(BOOKING_AUTH_RETURN_KEY);
          } catch (_) {}
          if (["results", "seatPanel", "passengerPanel", "reviewPanel"].includes(resumePanel)) {
            window.dispatchEvent(
              new CustomEvent("apniBus:customer-authenticated-for-booking", {
                detail: { panel: resumePanel },
              }),
            );
          } else {
            showDashboard();
          }
        }
        customerTab.addEventListener("click", async function () {
          saveActiveTab("customerTab");
          try {
            const current = await refreshSessionIfNeeded();
            if (current?.access_token && current?.user?.email) {
              saveSession(current);
              showDashboard();
            } else {
              if (current) localStorage.removeItem(SESSION_KEY);
              openAuth();
            }
          } catch (err) {
            localStorage.removeItem(SESSION_KEY);
            openAuth();
            showMessage(
              "The session could not be refreshed: " +
                err.message +
                ". Please log in again.",
            );
          }
        });
        el("bookTab").addEventListener("click", function () {
          authPanel.hidden = true;
          showCustomer();
        });
        el("authNewTicketBtn").addEventListener("click", function () {
          authPanel.hidden = true;
          showCustomer();
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
        authSwitchBtn.addEventListener("click", function () {
          setMode(!registerMode);
        });
        el("regMobile").addEventListener("input", function () {
          this.value = this.value.replace(/\D/g, "").slice(0, 10);
        });
        registerForm.addEventListener("submit", async function (event) {
          event.preventDefault();
          const name = el("regName").value.trim(),
            mobile = el("regMobile").value.trim();
          const email = el("regEmail").value.trim().toLowerCase(),
            password = el("regPassword").value,
            confirmPassword = el("regConfirmPassword").value;
          if (!name || name.length > 80) {
            showMessage("Enter a valid full name.");
            return;
          }
          if (!/^[6-9][0-9]{9}$/.test(mobile)) {
            showMessage("The mobile number must contain exactly 10 digits.");
            return;
          }
          if (password.length < 6) {
            showMessage("The password must be at least 6 characters long.");
            return;
          }
          if (password !== confirmPassword) {
            showMessage("The passwords do not match.");
            return;
          }
          const button = registerForm.querySelector('button[type="submit"]');
          button.disabled = true;
          showMessage("Creating account...");
          try {
            const data = await authRequest("signup", {
              email,
              password,
              data: { full_name: name, mobile },
            });
            if (data.access_token && data.user?.id) {
              await completeLogin(data);
              alert("Customer account created successfully.");
            } else {
              registerForm.reset();
              setMode(false);
              showMessage(
                "Account created. Check your email for the verification link, then log in.",
              );
            }
          } catch (err) {
            showMessage("Registration failed: " + err.message);
          } finally {
            button.disabled = false;
          }
        });
        loginForm.addEventListener("submit", async function (event) {
          event.preventDefault();
          const email = el("loginEmail").value.trim().toLowerCase(),
            password = el("loginPassword").value;
          const button = loginForm.querySelector('button[type="submit"]');
          button.disabled = true;
          showMessage("Logging in...");
          try {
            const data = await authRequest("token?grant_type=password", {
              email,
              password,
            });
            await completeLogin(data);
          } catch (err) {
            showMessage("Login failed: " + err.message);
          } finally {
            button.disabled = false;
          }
        });
        async function logout() {
          const current = session();
          try {
            if (current?.access_token)
              await authRequest("logout", {}, current.access_token);
          } catch (_) {}
          localStorage.removeItem(SESSION_KEY);
          const dashboard = el("dashboardPanel");
          if (dashboard) dashboard.hidden = true;
          refreshAuthStatus();
          openAuth();
          showMessage("You have been logged out.");
        }
        logoutBtn.addEventListener("click", logout);
        if (dashboardLogoutBtn)
          dashboardLogoutBtn.addEventListener("click", logout);
        (async function restore() {
          try {
            const current = await refreshSessionIfNeeded();
            if (current?.access_token && current?.user?.email) {
              saveSession(current);
              refreshAuthStatus();
            } else {
              if (current) localStorage.removeItem(SESSION_KEY);
              refreshAuthStatus();
            }
          } catch (err) {
            localStorage.removeItem(SESSION_KEY);
            refreshAuthStatus();
            showMessage("Your session has expired. Please log in again.");
          }
        })();
      })();
      // Restore the last top-level tab on refresh. Booking steps return to the
      // safe New Ticket start because their in-memory trip data is page-local.
      (function restoreActiveTabAfterAuthInit() {
        const state = history.state?.busTripNavigation ? history.state : null;
        const savedTab = state?.tab || "bookTab";
        if (savedTab === "adminTab") {
          saveActiveTab("adminTab");
          ["searchPanel", "results", "seatPanel", "passengerPanel", "reviewPanel", "ticketPanel", "pnrPanel", "dashboardPanel", "authPanel", "adminPanel", "adminLoginPanel"].forEach((id) => {
            const panel = $(id);
            if (panel) panel.hidden = true;
          });
          return;
        }
        if (savedTab === "customerTab" && state) {
          restoreAppNavigation(state);
          return;
        }
        saveActiveTab("bookTab");
        restoringAppNavigation = true;
        showCustomer();
        restoringAppNavigation = false;
        replaceAppNavigation("searchPanel", "bookTab");
      })();
      /* ADMIN LOGIN / LOGOUT — SUPABASE AUTH */
      (function initAdminAuth() {
        const ADMIN_SESSION_KEY = "apniBus_admin_session";
        const adminLoginPanel = document.getElementById("adminLoginPanel");
        const adminPanel = document.getElementById("adminPanel");
        const adminTab = document.getElementById("adminTab");
        const loginForm = document.getElementById("adminLoginForm");
        const message = document.getElementById("adminLoginMessage");
        function isAdminLoggedIn() {
          return (
            !!getAdminAccessToken() &&
            sessionStorage.getItem(ADMIN_SESSION_KEY) === "true"
          );
        }
        function hideOtherPanels() {
          [
            "searchPanel",
            "results",
            "seatPanel",
            "passengerPanel",
            "reviewPanel",
            "ticketPanel",
            "pnrPanel",
            "dashboardPanel",
            "authPanel",
          ].forEach((id) => {
            const panel = document.getElementById(id);
            if (panel) panel.hidden = true;
          });
        }
        function openAdminLogin() {
          hideOtherPanels();
          adminPanel.hidden = true;
          adminLoginPanel.hidden = false;
          message.textContent =
            "Apna Supabase Admin email aur password daalein.";
        }
        function openAdminPanel() {
          window.resetBusTripAdminWorkflow?.();
          saveActiveTab("admin");

          if (!isAdminLoggedIn()) {
            recordAppNavigation("adminLoginPanel", "adminTab");
            openAdminLogin();
            return;
          }
          recordAppNavigation("adminPanel", "adminTab");
          hideOtherPanels();
          adminLoginPanel.hidden = true;
          adminPanel.hidden = false;
          renderAdmin();
        }
        window.addEventListener("admin-session-expired", () => {
          stopAdminNotificationRealtime().catch(() => {});
          openAdminLogin();
          message.textContent = "Admin session expired. Please log in again.";
        });
        loginForm.addEventListener("submit", async function (event) {
          event.preventDefault();
          const email = document
            .getElementById("adminUsername")
            .value.trim()
            .toLowerCase();
          const password = document.getElementById("adminPassword").value;
          const submit = loginForm.querySelector('button[type="submit"]');
          submit.disabled = true;
          message.textContent = "Logging in...";
          try {
            const data = await adminAuthRequest(
              "/auth/v1/token?grant_type=password",
              { method: "POST", body: JSON.stringify({ email, password }) },
            );
            if (!data.access_token || !data.user?.id)
              throw new Error("The login response did not include a token.");
            // Authentication alone is not Admin authorization. Verify membership server-side.
            const roleResponse = await fetch(
              SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/app_is_admin",
              {
                method: "POST",
                headers: {
                  apikey: SUPABASE_PUBLISHABLE_KEY,
                  Authorization: "Bearer " + data.access_token,
                  "Content-Type": "application/json",
                },
                body: "{}",
              },
            );
            const roleRaw = await roleResponse.text();
            let isAdmin = null;
            try {
              isAdmin = roleRaw ? JSON.parse(roleRaw) : null;
            } catch (_) {
              isAdmin = null;
            }
            if (!roleResponse.ok || isAdmin !== true) {
              try {
                await adminAuthRequest("/auth/v1/logout", {
                  method: "POST",
                  headers: { Authorization: "Bearer " + data.access_token },
                });
              } catch (_) {}
              throw new Error(
                "This account does not have Admin permissions. Customer accounts cannot access the Admin Panel.",
              );
            }
            sessionStorage.setItem(
              "apniBus_admin_access_token",
              data.access_token,
            );
            if (data.refresh_token)
              sessionStorage.setItem(
                "apniBus_admin_refresh_token",
                data.refresh_token,
              );
            sessionStorage.setItem(ADMIN_SESSION_KEY, "true");
            loginForm.reset();
            openAdminPanel();
          } catch (error) {
            message.textContent = "Admin login failed: " + error.message;
          } finally {
            submit.disabled = false;
          }
        });
        adminTab.addEventListener("click", openAdminPanel);
        const backButton = document.getElementById("adminLoginBackBtn");
        if (backButton)
          backButton.addEventListener("click", function () {
            adminLoginPanel.hidden = true;
            adminPanel.hidden = true;
            showCustomer();
            window.scrollTo({ top: 0, behavior: "smooth" });
          });
        const logoutButton = document.createElement("button");
        logoutButton.type = "button";
        logoutButton.setAttribute("aria-label", "Logout");
        logoutButton.title = "Logout";
        logoutButton.innerHTML =
          '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M10.09 15.59 11.5 17l5-5-5-5-1.41 1.41L12.67 11H3v2h9.67zM19 3H5c-1.1 0-2 .9-2 2v4h2V5h14v14H5v-4H3v4c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/></svg>';
        logoutButton.id = "adminLogoutBtn";
        logoutButton.addEventListener("click", async function () {
          const token = getAdminAccessToken();
          try {
            if (token)
              await adminAuthRequest("/auth/v1/logout", {
                method: "POST",
                headers: { Authorization: "Bearer " + token },
              });
          } catch (_) {}
          try {
            sessionStorage.removeItem(ADMIN_SESSION_KEY);
            sessionStorage.removeItem("apniBus_admin_access_token");
            sessionStorage.removeItem("apniBus_admin_refresh_token");
          } catch (_) {}
          await stopAdminNotificationRealtime();
          adminPanel.hidden = true;
          openAdminLogin();
          message.textContent = "Admin logged out.";
        });
        const adminHeaderActions =
          adminPanel.querySelector(".admin-header-actions") ||
          document.createElement("div");
        adminHeaderActions.classList.add("admin-header-actions");
        const notificationTopbar = adminPanel.querySelector(".admin-topbar");
        const notificationBell = notificationTopbar?.querySelector(
          "#adminNotificationBell",
        );
        if (notificationBell) adminHeaderActions.appendChild(notificationBell);
        adminHeaderActions.appendChild(logoutButton);
        notificationTopbar?.remove();

        // Restore the Admin screen AFTER its event handlers are initialized.
        // The earlier page-level tab restore runs before this initializer and
        // used to be overwritten by hiding both panels here.
        let restoreAdminTab = false;
        try {
          const savedTab = localStorage.getItem("apniBus_activeTab");
          restoreAdminTab =
            savedTab === "adminTab" ||
            savedTab === "admin" ||
            savedTab === "adminPanel";
        } catch (_) {}

        if (restoreAdminTab) {
          openAdminPanel();
        } else {
          adminPanel.hidden = true;
          adminLoginPanel.hidden = true;
        }
      })();
