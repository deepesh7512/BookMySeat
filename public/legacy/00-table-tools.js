(() => {
          const iconPaths = {
            view: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
            edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
            print: '<path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/><path d="M18 12h.01"/>',
            save: '<path d="M5 3h12l4 4v14H3V3h2Z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/>',
            delete: '<path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m4 4v7m6-7v7"/>',
            cancel: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
            verify: '<path d="m5 12 4 4L19 6"/><circle cx="12" cy="12" r="10"/>',
            warning: '<path d="M12 3 2.8 19h18.4L12 3Z"/><path d="M12 9v4m0 3h.01"/>',
            refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"/>',
            add: '<path d="M12 5v14M5 12h14"/>',
            archive: '<path d="M3 5h18v4H3zM5 9v11h14V9m-9 4h4"/>',
            manage: '<path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M1 10h6m2 2h6m2 6h6"/>',
            download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
            more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
          };
          function iconKind(label,button) {
            const value=String(label||"").toLowerCase();
            if(button.classList.contains("is-edit")||/\b(edit|update)\b/.test(value))return "edit";
            if(/\b(print|print ticket)\b/.test(value))return "print";
            if(/\b(save|save payment|save schedule)\b/.test(value))return "save";
            if(/\b(delete|remove|permanently delete)\b/.test(value)||/\barchive\b/.test(value))return /\barchive\b/.test(value)?"archive":"delete";
            if(/\bcancel\b/.test(value)||/\breject\b/.test(value))return "cancel";
            if(/\b(request changes|correction|warning|objection)\b/.test(value))return "warning";
            if(/\b(reconcile|refresh|retry|sync)\b/.test(value))return "refresh";
            if(/\b(add|register)\b/.test(value))return "add";
            if(/\b(manage|settings)\b/.test(value))return "manage";
            if(/\b(verify|approve|verified|mark kyc)\b/.test(value))return "verify";
            if(button.classList.contains("is-view")||/\b(view|details|review|open|ticket)\b/.test(value))return "view";
            if(/\b(download|export)\b/.test(value))return "download";
            return "more";
          }
          function iconifyButton(button) {
            if(button.classList.contains("fleet-status-toggle")||button.getAttribute("role")==="switch")return false;
            if(button.classList.contains("admin-icon-action")&&button.querySelector("svg"))return true;
            const label=button.dataset.adminActionLabel||button.getAttribute("aria-label")||button.title||button.textContent.trim();
            if(!label)return false;
            const kind=iconKind(label,button),svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
            button.dataset.adminActionLabel=label;button.dataset.adminActionIcon=kind;button.classList.add("admin-icon-action");button.title=label;button.setAttribute("aria-label",label);
            svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.8");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");svg.innerHTML=iconPaths[kind]||iconPaths.more;button.replaceChildren(svg);return true;
          }
          function decorateTable(table) {
            if(!table||!table.matches("table"))return;
            const header=table.tHead?.rows?.[table.tHead.rows.length-1];if(!header)return;
            const actionColumns=[...header.cells].map((heading,index)=>({heading,index})).filter(({heading})=>/^actions?$/i.test(String(heading.textContent||"").trim()));
            if(!actionColumns.length)return;
            for(const {heading,index} of actionColumns){
              heading.classList.add("admin-actions-heading");
              const cells=[];
              for(const body of table.tBodies){
                for(const tr of body.rows){
                  if(tr.cells.length!==header.cells.length)continue;
                  const cell=tr.cells[index];if(!cell||cell.colSpan>1)continue;
                  cell.classList.add("action-cell","admin-actions-cell");
                  let actionRow=cell.querySelector(":scope > .admin-actions-inline");
                  if(!actionRow){actionRow=document.createElement("div");actionRow.className="admin-actions-inline";while(cell.firstChild)actionRow.appendChild(cell.firstChild);cell.appendChild(actionRow);}
                  else for(const child of [...cell.childNodes])if(child!==actionRow)actionRow.appendChild(child);
                  cells.push(cell);for(const button of actionRow.querySelectorAll("button"))iconifyButton(button);
                }
              }
              let width=Math.max(110,Math.ceil(heading.scrollWidth||0));
              for(const cell of cells){
                const controls=[...cell.querySelectorAll("button,select,input")];
                const controlWidth=(control)=>control.matches("select,input")?Number.parseFloat(getComputedStyle(control).width)||112:control.classList.contains("fleet-status-toggle")?38:32;
                const needed=16+controls.reduce((total,control)=>total+controlWidth(control),0)+Math.max(0,controls.length-1)*5;
                width=Math.max(width,needed);
              }
              heading.style.width=width+"px";heading.style.minWidth=width+"px";heading.style.maxWidth=width+"px";
              for(const cell of cells){cell.style.width=width+"px";cell.style.minWidth=width+"px";cell.style.maxWidth=width+"px";}
            }
          }
          function scan(node,root) {
            if(node?.nodeType!==1)return;
            const tables=[];if(node.matches("table"))tables.push(node);tables.push(...node.querySelectorAll("table"));
            if(node.closest("table"))tables.push(node.closest("table"));
            for(const table of new Set(tables))if(root.contains(table))decorateTable(table);
          }
          function start() {
            const root=document.body;if(!root)return;
            root.querySelectorAll("table").forEach(decorateTable);
            new MutationObserver((mutations)=>{for(const mutation of mutations){if(mutation.target?.nodeType===1)scan(mutation.target,root);for(const node of mutation.addedNodes)scan(node,root);}}).observe(root,{childList:true,subtree:true});
          }
          window.BusTripAdminTableTools={decorateTable,iconifyButton};
          if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
        })();
