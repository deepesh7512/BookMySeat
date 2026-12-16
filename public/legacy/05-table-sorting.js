(function enableApniBusTableSorting() {
        function cellValue(cell) {
          if (!cell) return "";
          if (cell.dataset && cell.dataset.sortValue) return cell.dataset.sortValue;
          return (cell.innerText || cell.textContent || "").trim();
        }
        function compare(a, b) {
          const da = Date.parse(a), db = Date.parse(b);
          if (!Number.isNaN(da) && !Number.isNaN(db)) return da - db;
          const cleanA = String(a).replace(/[₹,\s]/g, "");
          const cleanB = String(b).replace(/[₹,\s]/g, "");
          if (cleanA !== "" && cleanB !== "" && Number.isFinite(Number(cleanA)) && Number.isFinite(Number(cleanB)))
            return Number(cleanA) - Number(cleanB);
          return String(a).localeCompare(String(b), "en", { numeric:true, sensitivity:"base" });
        }
        document.addEventListener("click", function (event) {
          const th = event.target.closest("table thead th");
          if (!th) return;
          const label = (th.textContent || "").trim();
          if (!label || /^(action)$/i.test(label)) return;
          const table = th.closest("table"), tbody = table?.tBodies?.[0];
          if (!tbody || !tbody.rows.length) return;
          const column = Array.from(th.parentElement.children).indexOf(th);
          const direction = th.dataset.sortDirection === "asc" ? "desc" : "asc";
          th.parentElement.querySelectorAll("th").forEach((head) => {
            head.dataset.sortDirection = "";
            const old = head.querySelector(".sort-indicator"); if (old) old.remove();
          });
          th.dataset.sortDirection = direction;
          const marker = document.createElement("span");
          marker.className = "sort-indicator";
          marker.textContent = direction === "asc" ? "▲" : "▼";
          th.appendChild(marker);
          Array.from(tbody.rows).sort((ra, rb) => {
            const result = compare(cellValue(ra.cells[column]), cellValue(rb.cells[column]));
            return direction === "asc" ? result : -result;
          }).forEach((row) => tbody.appendChild(row));
        });
        function markSortableHeaders() {
          document.querySelectorAll("#adminPanel table thead th, #dashboardPanel table thead th").forEach((th) => {
            const label = (th.textContent || "").trim();
            if (label && !/^(action)$/i.test(label)) th.classList.add("sortable");
          });
        }
        markSortableHeaders();
        new MutationObserver(markSortableHeaders).observe(document.body, { childList:true, subtree:true });
      })();
