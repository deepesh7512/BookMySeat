// Android system Back should follow the visible booking step before exiting.
      window.handleApniBusAndroidBack = function () {
        const visible = (id) => {
          const element = document.getElementById(id);
          return Boolean(element && !element.hidden);
        };
        const click = (id) => {
          const element = document.getElementById(id);
          if (!element) return false;
          element.click();
          return true;
        };

        if (visible("journeyCalendarBackdrop")) {
          document.getElementById("journeyCalendarBackdrop").hidden = true;
          document.getElementById("dateDisplay")?.setAttribute("aria-expanded", "false");
          return true;
        }
        if (visible("ticketPanel")) return click("ticketBackBtn");
        if (visible("reviewPanel")) return click("reviewBackBtn");
        if (visible("passengerPanel")) return click("passengerBackBtn");
        if (visible("seatPanel")) return click("seatBackBtn");
        if (visible("results")) return click("resultsBackBtn");
        if (visible("authPanel")) return click("authNewTicketBtn");
        if (visible("adminLoginPanel")) return click("adminLoginBackBtn");
        if (visible("dashboardPanel")) return click("dashboardSearchBtn");
        if (visible("adminPanel")) {
          const activeAdminTab = document.querySelector(".admin-nav-btn.active");
          if (activeAdminTab?.dataset.adminTarget !== "overview") {
            document.querySelector('.admin-nav-btn[data-admin-target="overview"]')?.click();
            return true;
          }
        }
        return false;
      };
