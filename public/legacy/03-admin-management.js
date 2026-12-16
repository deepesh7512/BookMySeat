/* BUSTRIP current ADMIN MANAGEMENT */
      (() => {
        const $a = (id) => document.getElementById(id);
        let adminPopupTimer = 0;
        const msg = (text, bad = false) => {
          const el = $a("currentAdminMessage");
          if (el) el.textContent = text;
          let popup = $a("adminMessagePopup");
          if (!popup) {
            popup = document.createElement("div");
            popup.id = "adminMessagePopup";
            popup.className = "admin-message-popup";
            popup.setAttribute("role", "status");
            popup.setAttribute("aria-live", "polite");
            const mark = document.createElement("span"); mark.className = "popup-mark";
            const body = document.createElement("span"); body.className = "popup-text";
            const close = document.createElement("button"); close.type = "button"; close.setAttribute("aria-label", "Dismiss message"); close.textContent = "×";
            close.addEventListener("click", () => { popup.classList.remove("visible"); window.clearTimeout(adminPopupTimer); });
            popup.append(mark, body, close); document.body.appendChild(popup);
          }
          popup.classList.toggle("error", bad);
          popup.querySelector(".popup-mark").textContent = bad ? "!" : "✓";
          popup.querySelector(".popup-text").textContent = text;
          popup.setAttribute("role", bad ? "alert" : "status");
          popup.setAttribute("aria-live", bad ? "assertive" : "polite");
          popup.classList.add("visible");
          window.clearTimeout(adminPopupTimer);
          adminPopupTimer = window.setTimeout(() => popup.classList.remove("visible"), 4800);
        };
        const api = "/rest/v1/";
        const enc = (v) => encodeURIComponent(v);
        const legacySharedRouteRpc = {
          app_admin_shared_route_save: "app_shared_route_save",
          app_admin_shared_route_create_return: "app_shared_route_create_return",
          app_admin_shared_route_delete: "app_shared_route_delete",
          app_admin_shared_route_save_stop: "app_shared_route_save_stop",
          app_admin_shared_route_delete_stop: "app_shared_route_delete_stop",
          app_admin_shared_route_save_fare: "app_shared_route_save_fare",
          app_admin_shared_route_delete_fare: "app_shared_route_delete_fare",
        };
        const req = async (path, options = {}) => {
          const requestOptions = {
            ...options,
            headers: {
              Prefer: "return=representation",
              ...(options.headers || {}),
            },
          };
          try {
            return await adminBusRequest(api + path, requestOptions);
          } catch (error) {
            const legacyRpc = path.startsWith("rpc/") ? legacySharedRouteRpc[path.slice(4)] : null;
            const detail = String(error?.message || "").toLowerCase();
            const endpointMissing = detail.includes("pgrst202") || detail.includes("schema cache") || detail.includes("could not find the function");
            if (!legacyRpc || !endpointMissing) throw error;
            return await adminBusRequest(api + "rpc/" + legacyRpc, requestOptions);
          }
        };
        const mutateSharedRoute = (rpcName, payload) =>
          req("rpc/" + rpcName, {method:"POST",body:JSON.stringify(payload)});
        const fill = (id, rows, value, label, first = "Select...") => {
          const el = $a(id);
          if (!el) return;
          const old = el.value;
          el.replaceChildren();
          const op = document.createElement("option");
          op.value = "";
          op.textContent = first;
          el.appendChild(op);
          (rows || []).forEach((x) => {
            const o = document.createElement("option");
            o.value = x[value];
            o.textContent = label(x);
            el.appendChild(o);
          });
          if ([...el.options].some((o) => o.value === old)) el.value = old;
        };
        const exhaustedAdminTablePages = new Set();
        let customerBatuaPageSize = 50;
        let customerBatuaItems = [];
        let customerBatuaOffset = 0;
        let customerBatuaTotal = 0;
        let customerBatuaLoading = false;
        let customerBatuaReloadPending = false;
        let customerBatuaSearchTimer = 0;
        let selectedBatuaCustomer = null;
      let customerDirectoryItems = [];
      let customerDirectoryOffset = 0;
      let customerDirectoryTotal = 0;
      let customerDirectoryPageSize = 50;
      let customerDirectoryLoading = false;
      let customerDirectoryReloadPending = false;
      let customerDirectorySearchTimer = 0;
      let selectedCustomerProfile = null;
      let selectedCustomerDisabled = false;
        const customerBatuaMoney = (value) => new Intl.NumberFormat("en-IN", {style:"currency",currency:"INR",minimumFractionDigits:2}).format(Number(value)||0);
        const customerBatuaDate = (value) => value ? new Date(value).toLocaleString("en-IN", {dateStyle:"medium",timeStyle:"short"}) : "—";
        const customerBatuaCell = (row, text, className = "") => { const cell=document.createElement("td"); if(className)cell.className=className; cell.textContent=text; row.appendChild(cell); return cell; };
        const customerBatuaEmpty = (body, text, columns) => { const row=document.createElement("tr"),cell=document.createElement("td");cell.colSpan=columns;cell.textContent=text;row.appendChild(cell);body.replaceChildren(row); };
      const renderCustomerDirectoryRows = () => {
        const body=$a("customerDirectoryRows");if(!body)return;
        if(!customerDirectoryItems.length){customerBatuaEmpty(body,$a("customerDirectorySearch")?.value.trim()?"No matching customer accounts.":"No customer accounts found.",5);return;}
        const fragment=document.createDocumentFragment();
        customerDirectoryItems.forEach((customer)=>{
          const row=document.createElement("tr");
          customerBatuaCell(row,customer.customer_name||"Customer");
          customerBatuaCell(row,customer.email||"—");
          customerBatuaCell(row,customer.phone||"—");
          customerBatuaCell(row,customer.last_sign_in_at?customerBatuaDate(customer.last_sign_in_at):"Never logged in");
          const actions=customerBatuaCell(row,"");actions.className="admin-actions-cell";
          const manage=document.createElement("button");manage.type="button";manage.className="row-action is-view";manage.textContent="Manage";manage.setAttribute("aria-label","Manage profile for "+(customer.customer_name||customer.email||"customer"));
          manage.addEventListener("click",()=>openCustomerProfile(customer));
          actions.appendChild(manage);fragment.appendChild(row);
        });
        body.replaceChildren(fragment);
      };
      const updateCustomerDirectoryPager = () => {
        const loaded=customerDirectoryItems.length;
        $a("customerDirectoryCount").textContent=customerDirectoryTotal?`Showing ${loaded} of ${customerDirectoryTotal} customer(s)`:"No customers found";
        $a("customerDirectoryPageLabel").textContent=customerDirectoryTotal>loaded?`${customerDirectoryTotal-loaded} more customer(s) available`:"All matching customers loaded";
        $a("customerDirectoryLoadMore").hidden=loaded>=customerDirectoryTotal||customerDirectoryTotal===0;
        $a("customerDirectoryLoadMore").disabled=customerDirectoryLoading;
        $a("customerDirectoryStatLoaded").textContent=`${loaded} / ${customerDirectoryTotal}`;
        $a("customerDirectoryStatBooked").textContent=String(customerDirectoryItems.filter((customer)=>Number(customer.booking_count)>0).length);
        $a("customerDirectoryStatBookings").textContent=String(customerDirectoryItems.reduce((total,customer)=>total+(Number(customer.booking_count)||0),0));
      };
      const loadCustomers = async (reset=true) => {
        if(customerDirectoryLoading){if(reset)customerDirectoryReloadPending=true;return;}
        if(reset){customerDirectoryOffset=0;customerDirectoryTotal=0;customerDirectoryItems=[];customerBatuaEmpty($a("customerDirectoryRows"),"Loading customer accounts…",5);}
        customerDirectoryLoading=true;updateCustomerDirectoryPager();
        try{
          const rows=await req("rpc/app_admin_list_customer_directory",{method:"POST",body:JSON.stringify({p_search:$a("customerDirectorySearch")?.value.trim()||"",p_limit:customerDirectoryPageSize,p_offset:customerDirectoryOffset})});
          const safe=Array.isArray(rows)?rows:[];customerDirectoryItems=reset?safe:customerDirectoryItems.concat(safe);customerDirectoryOffset=customerDirectoryItems.length;customerDirectoryTotal=Number(safe[0]?.total_count)||customerDirectoryItems.length;renderCustomerDirectoryRows();
          $a("customerDirectoryMessage").textContent=`Loaded ${customerDirectoryItems.length} customer account(s).`;
        }catch(error){if(reset)customerBatuaEmpty($a("customerDirectoryRows"),"Could not load customers: "+error.message,5);$a("customerDirectoryMessage").textContent="Customer directory could not be loaded.";}
        finally{customerDirectoryLoading=false;updateCustomerDirectoryPager();if(customerDirectoryReloadPending){customerDirectoryReloadPending=false;loadCustomers(true);}}
      };
      $a("refreshCustomers")?.addEventListener("click",()=>loadCustomers(true));
      $a("customerDirectoryLoadMore")?.addEventListener("click",()=>loadCustomers(false));
      $a("customerDirectoryPageSize")?.addEventListener("change",(event)=>{customerDirectoryPageSize=Math.max(1,Math.min(100,Number(event.target.value)||50));loadCustomers(true);});
      $a("customerDirectorySearch")?.addEventListener("input",()=>{window.clearTimeout(customerDirectorySearchTimer);customerDirectorySearchTimer=window.setTimeout(()=>loadCustomers(true),260);});
      const customerManagementRequest=(payload)=>{
        if(typeof window.busTripAdminCustomerManagement!=="function")throw new Error("Customer management service is not available. Deploy the admin-customer-management Edge Function first.");
        return window.busTripAdminCustomerManagement(payload);
      };
      const showCustomerBookings=(customer)=>{
        const query=customer?.email||customer?.phone||customer?.customer_name||"";
        document.querySelector('.admin-nav-btn[data-admin-target="bookings"]')?.click();
        window.setTimeout(()=>{const input=document.querySelector(".admin-bookings-search");if(input){input.value=query;input.dispatchEvent(new Event("input",{bubbles:true}));}},0);
      };
      const showCustomerBatua=(customer)=>{
        if(!customer)return;
        $a("customerBatuaSearch").value=customer.customer_user_id||"";
        document.querySelector('.admin-nav-btn[data-admin-target="customer-batua"]')?.click();
      };
      const updateCustomerAccessState=(disabled)=>{
        selectedCustomerDisabled=disabled;
        const state=$a("customerProfileState"),toggle=$a("toggleCustomerAccess");
        state.textContent=disabled?"Deactivated":"Active";
        state.classList.toggle("is-disabled",disabled);
        toggle.textContent=disabled?"Reactivate account":"Deactivate account";
        toggle.classList.toggle("is-positive",disabled);
        toggle.classList.toggle("is-warning",!disabled);
      };
      const openCustomerProfile=async(customer)=>{
        selectedCustomerProfile=customer;
        $a("customerProfileDetail").hidden=false;
        $a("customerProfileTitle").textContent=customer.customer_name||"Customer";
        $a("customerProfileMeta").textContent=[customer.email,customer.phone].filter(Boolean).join(" · ");
        $a("customerProfileName").value=customer.customer_name||"";
        $a("customerProfileEmail").value=customer.email||"";
        $a("customerProfileMobile").value=customer.phone||"";
        $a("customerProfileState").textContent="Loading account status…";
        $a("customerProfileVerified").textContent="";
        $a("customerProfileJoined").textContent="Loading…";
        $a("customerProfileLastSignIn").textContent="Loading…";
        $a("customerProfileFormStatus").textContent="";
        $a("customerProfileDetail").scrollIntoView({behavior:"smooth",block:"start"});
        try{
          const profile=await customerManagementRequest({action:"get",customer_user_id:customer.customer_user_id});
          if(selectedCustomerProfile?.customer_user_id!==customer.customer_user_id)return;
          selectedCustomerProfile={...customer,...profile};
          $a("customerProfileName").value=profile.full_name||customer.customer_name||"";
          $a("customerProfileEmail").value=profile.email||customer.email||"";
          $a("customerProfileMobile").value=profile.mobile||customer.phone||"";
          $a("customerProfileJoined").textContent=profile.created_at?customerBatuaDate(profile.created_at):"Unavailable";
          $a("customerProfileLastSignIn").textContent=profile.last_sign_in_at?customerBatuaDate(profile.last_sign_in_at):"Never";
          const bannedUntil=profile.banned_until?new Date(profile.banned_until).getTime():0;
          updateCustomerAccessState(Boolean(bannedUntil&&bannedUntil>Date.now()));
          $a("customerProfileVerified").textContent=profile.email_confirmed_at?"Email verified":"Email not verified";
        }catch(error){$a("customerProfileState").textContent="Status unavailable";$a("customerProfileFormStatus").textContent=error.message||"Could not load customer profile.";}
      };
      $a("openCustomerOnboarding")?.addEventListener("click",()=>{$a("customerOnboardingForm").hidden=false;$a("customerOnboardStatus").textContent="";$a("customerOnboardName").focus();});
      $a("closeCustomerOnboarding")?.addEventListener("click",()=>{$a("customerOnboardingForm").hidden=true;});
      $a("customerOnboardingForm")?.addEventListener("submit",async(event)=>{
        event.preventDefault();const button=$a("sendCustomerInvite");button.disabled=true;$a("customerOnboardStatus").textContent="Sending secure invitation…";
        try{
          const result=await customerManagementRequest({action:"invite",full_name:$a("customerOnboardName").value.trim(),email:$a("customerOnboardEmail").value.trim(),mobile:$a("customerOnboardMobile").value.trim()});
          $a("customerOnboardStatus").textContent=`Invitation sent to ${result.email||$a("customerOnboardEmail").value.trim()}. The customer can set their password from the email.`;
          event.currentTarget.reset();await loadCustomers(true);
        }catch(error){$a("customerOnboardStatus").textContent=error.message||"Could not send the customer invitation.";}
        finally{button.disabled=false;}
      });
      $a("closeCustomerProfile")?.addEventListener("click",()=>{$a("customerProfileDetail").hidden=true;selectedCustomerProfile=null;});
      $a("customerProfileForm")?.addEventListener("submit",async(event)=>{
        event.preventDefault();const customer=selectedCustomerProfile;if(!customer)return;const button=$a("saveCustomerProfile");button.disabled=true;$a("customerProfileFormStatus").textContent="Saving profile…";
        try{
          const result=await customerManagementRequest({action:"update_profile",customer_user_id:customer.customer_user_id,full_name:$a("customerProfileName").value.trim(),mobile:$a("customerProfileMobile").value.trim()});
          selectedCustomerProfile={...customer,...result};$a("customerProfileTitle").textContent=result.full_name;$a("customerProfileMeta").textContent=[result.email,result.mobile].filter(Boolean).join(" · ");$a("customerProfileFormStatus").textContent="Customer profile updated.";await loadCustomers(true);
        }catch(error){$a("customerProfileFormStatus").textContent=error.message||"Could not update customer profile.";}
        finally{button.disabled=false;}
      });
      $a("viewCustomerBookings")?.addEventListener("click",()=>showCustomerBookings(selectedCustomerProfile));
      $a("openCustomerBatua")?.addEventListener("click",()=>showCustomerBatua(selectedCustomerProfile));
      $a("sendCustomerPasswordReset")?.addEventListener("click",async()=>{
        const customer=selectedCustomerProfile;if(!customer)return;
        if(!window.confirm(`Send a password reset email to ${customer.email||"this customer"}?`))return;
        const button=$a("sendCustomerPasswordReset");button.disabled=true;$a("customerProfileFormStatus").textContent="Requesting password reset email…";
        try{await customerManagementRequest({action:"password_reset",customer_user_id:customer.customer_user_id});$a("customerProfileFormStatus").textContent=`Password reset email requested for ${customer.email}.`;}
        catch(error){$a("customerProfileFormStatus").textContent=error.message||"Could not send password reset email.";}
        finally{button.disabled=false;}
      });
      $a("toggleCustomerAccess")?.addEventListener("click",async()=>{
        const customer=selectedCustomerProfile;if(!customer)return;const disabled=!selectedCustomerDisabled;
        if(!window.confirm(`${disabled?"Deactivate":"Reactivate"} ${customer.full_name||customer.customer_name||customer.email||"this customer"}'s account?`))return;
        const button=$a("toggleCustomerAccess");button.disabled=true;$a("customerProfileFormStatus").textContent=disabled?"Deactivating account…":"Reactivating account…";
        try{await customerManagementRequest({action:"set_access",customer_user_id:customer.customer_user_id,disabled});updateCustomerAccessState(disabled);$a("customerProfileFormStatus").textContent=disabled?"Customer account deactivated.":"Customer account reactivated.";}
        catch(error){$a("customerProfileFormStatus").textContent=error.message||"Could not update customer access.";}
        finally{button.disabled=false;}
      });
        const renderCustomerBatuaRows = () => {
          const body=$a("customerBatuaRows"); if(!body)return;
          if(!customerBatuaItems.length){customerBatuaEmpty(body,$a("customerBatuaSearch")?.value.trim()?"No matching customer accounts.":"No customer accounts found.",7);return;}
          const fragment=document.createDocumentFragment();
          customerBatuaItems.forEach((customer)=>{
            const row=document.createElement("tr");
            const person=customerBatuaCell(row,""),personContent=document.createElement("div");personContent.className="customer-batua-person";
            const name=document.createElement("strong");name.textContent=customer.customer_name||"Customer";
            personContent.append(name);person.appendChild(personContent);
            const contact=customerBatuaCell(row,""),contactContent=document.createElement("div");contactContent.className="customer-batua-contact";
            [customer.email,customer.phone].filter(Boolean).forEach((value)=>{const line=document.createElement("span");line.textContent=value;contactContent.appendChild(line);});
            if(!contactContent.childElementCount)contactContent.textContent="—";contact.appendChild(contactContent);
            customerBatuaCell(row,String(Number(customer.booking_count)||0));
            customerBatuaCell(row,customerBatuaMoney(customer.batua_balance),"customer-batua-money");
            customerBatuaCell(row,String(Number(customer.activity_count)||0));
            customerBatuaCell(row,customer.latest_booking_at?customerBatuaDate(customer.latest_booking_at):"No bookings");
            const action=customerBatuaCell(row,"");action.className="admin-actions-cell";
            const manage=document.createElement("button");manage.type="button";manage.className="row-action is-view";manage.textContent="Manage";manage.setAttribute("aria-label","Manage Batua for "+(customer.customer_name||customer.email||"customer"));
            manage.addEventListener("click",()=>openCustomerBatuaDetails(customer));action.appendChild(manage);fragment.appendChild(row);
          });
          body.replaceChildren(fragment);
        };
        const updateCustomerBatuaPager = () => {
          const loaded=customerBatuaItems.length;
          $a("customerBatuaCount").textContent=customerBatuaTotal?`Showing ${loaded} of ${customerBatuaTotal} customer(s)`:"No customers found";
          $a("customerBatuaPageLabel").textContent=customerBatuaTotal>loaded?`${customerBatuaTotal-loaded} more customer(s) available`:"All matching customers loaded";
          $a("customerBatuaLoadMore").hidden=loaded>=customerBatuaTotal||customerBatuaTotal===0;
          $a("customerBatuaLoadMore").disabled=customerBatuaLoading;
          $a("customerBatuaStatLoaded").textContent=`${loaded} / ${customerBatuaTotal}`;
          $a("customerBatuaStatAccounts").textContent=String(customerBatuaItems.filter((customer)=>Number(customer.batua_balance)>0).length);
          $a("customerBatuaStatBookings").textContent=String(customerBatuaItems.reduce((total,customer)=>total+(Number(customer.booking_count)||0),0));
          $a("customerBatuaStatBalance").textContent=customerBatuaMoney(customerBatuaItems.reduce((total,customer)=>total+(Number(customer.batua_balance)||0),0));
        };
        const loadCustomerBatua = async (reset = true) => {
          if(customerBatuaLoading){if(reset)customerBatuaReloadPending=true;return;}
          if(reset){customerBatuaOffset=0;customerBatuaTotal=0;customerBatuaItems=[];customerBatuaEmpty($a("customerBatuaRows"),"Loading customer accounts…",7);}
          customerBatuaLoading=true;updateCustomerBatuaPager();
          try{
            const rows=await req("rpc/app_admin_list_customer_batua",{method:"POST",body:JSON.stringify({p_search:$a("customerBatuaSearch")?.value.trim()||"",p_limit:customerBatuaPageSize,p_offset:customerBatuaOffset})});
            const safe=Array.isArray(rows)?rows:[];customerBatuaItems=reset?safe:customerBatuaItems.concat(safe);customerBatuaOffset=customerBatuaItems.length;customerBatuaTotal=Number(safe[0]?.total_count)||customerBatuaItems.length;renderCustomerBatuaRows();
            $a("customerBatuaMessage").textContent=`Loaded ${customerBatuaItems.length} customer account(s).`;
          }catch(error){if(reset)customerBatuaEmpty($a("customerBatuaRows"),"Could not load customers: "+error.message,7);$a("customerBatuaMessage").textContent="Customer Batua list could not be loaded.";}
          finally{customerBatuaLoading=false;updateCustomerBatuaPager();if(customerBatuaReloadPending){customerBatuaReloadPending=false;loadCustomerBatua(true);}}
        };
        const renderCustomerBatuaHistory = (entries) => {
          const body=$a("customerBatuaHistoryRows");if(!body)return;
          if(!entries?.length){customerBatuaEmpty(body,"No Batua adjustments recorded for this customer.",4);return;}
          const fragment=document.createDocumentFragment();
          entries.forEach((entry)=>{const row=document.createElement("tr");customerBatuaCell(row,customerBatuaDate(entry.created_at));customerBatuaCell(row,(Number(entry.amount)>=0?"+":"")+customerBatuaMoney(entry.amount),Number(entry.amount)>=0?"customer-batua-adjustment-credit":"customer-batua-adjustment-debit");customerBatuaCell(row,entry.reason||"—");customerBatuaCell(row,String(entry.created_by||"").slice(0,8)||"—");fragment.appendChild(row);});body.replaceChildren(fragment);
        };
        const openCustomerBatuaDetails = async (customer) => {
          selectedBatuaCustomer=customer;$a("customerBatuaDetail").hidden=false;$a("customerBatuaDetailTitle").textContent=customer.customer_name||"Customer";$a("customerBatuaDetailContact").textContent=[customer.email,customer.phone].filter(Boolean).join(" · ")||customer.customer_user_id;$a("customerBatuaCurrentBalance").textContent=customerBatuaMoney(customer.batua_balance);$a("customerBatuaFormStatus").textContent="";customerBatuaEmpty($a("customerBatuaHistoryRows"),"Loading Batua history…",4);
          $a("customerBatuaDetailBookings").textContent=String(Number(customer.booking_count)||0);
          $a("customerBatuaDetailLatest").textContent=customer.latest_booking_at?customerBatuaDate(customer.latest_booking_at):"No bookings yet";
          $a("customerBatuaDetailEntries").textContent=String(Number(customer.activity_count)||0);
          $a("customerBatuaDetail").scrollIntoView({behavior:"smooth",block:"start"});
          try{const rows=await req("rpc/app_admin_list_customer_batua_transactions",{method:"POST",body:JSON.stringify({p_customer_user_id:customer.customer_user_id,p_limit:50,p_offset:0})});if(selectedBatuaCustomer?.customer_user_id===customer.customer_user_id)renderCustomerBatuaHistory(Array.isArray(rows)?rows:[]);}
          catch(error){customerBatuaEmpty($a("customerBatuaHistoryRows"),"Could not load adjustment history: "+error.message,4);}
        };
        $a("refreshCustomerBatua")?.addEventListener("click",()=>loadCustomerBatua(true));
        $a("customerBatuaLoadMore")?.addEventListener("click",()=>loadCustomerBatua(false));
        $a("customerBatuaPageSize")?.addEventListener("change",(event)=>{customerBatuaPageSize=Math.max(1,Math.min(100,Number(event.target.value)||50));loadCustomerBatua(true);});
        $a("customerBatuaSearch")?.addEventListener("input",()=>{window.clearTimeout(customerBatuaSearchTimer);customerBatuaSearchTimer=window.setTimeout(()=>loadCustomerBatua(true),260);});
        $a("closeCustomerBatuaDetail")?.addEventListener("click",()=>{$a("customerBatuaDetail").hidden=true;selectedBatuaCustomer=null;});
        $a("customerBatuaAdjustmentForm")?.addEventListener("submit",async(event)=>{
          event.preventDefault();const customer=selectedBatuaCustomer,delta=Number($a("customerBatuaDelta").value),reason=$a("customerBatuaReason").value.trim(),button=$a("saveCustomerBatuaAdjustment");
          if(!customer||!Number.isFinite(delta)||delta===0||reason.length<3){$a("customerBatuaFormStatus").textContent="Choose a customer, enter a non-zero amount and add a reason.";return;}
          const verb=delta>0?"issue":"remove";if(!window.confirm(`${verb==="issue"?"Issue":"Remove"} ${customerBatuaMoney(Math.abs(delta))} ${verb==="issue"?"in promotional Batua credits":"from promotional Batua credits"} for ${customer.customer_name||customer.email||"this customer"}? This adjustment will be recorded in the audit history.`))return;
          button.disabled=true;$a("customerBatuaFormStatus").textContent="Saving Batua adjustment…";
          try{const result=await req("rpc/app_admin_adjust_customer_batua",{method:"POST",body:JSON.stringify({p_customer_user_id:customer.customer_user_id,p_delta:delta,p_reason:reason})});const saved=Array.isArray(result)?result[0]:result;customer.batua_balance=Number(saved?.new_balance);$a("customerBatuaDelta").value="";$a("customerBatuaReason").value="";$a("customerBatuaCurrentBalance").textContent=customerBatuaMoney(customer.batua_balance);await loadCustomerBatua(true);const refreshed=customerBatuaItems.find((row)=>row.customer_user_id===customer.customer_user_id)||customer;await openCustomerBatuaDetails(refreshed);$a("customerBatuaFormStatus").textContent="Batua adjustment saved and recorded.";}
          catch(error){$a("customerBatuaFormStatus").textContent=error.message||"Could not save this Batua adjustment.";}
          finally{button.disabled=false;}
        });
        let sharedRoutes = [];
        const isSharedReturnRoute = (route) => sharedRoutes.some((candidate) => String(candidate.return_route_id || "") === String(route.route_id) && String(candidate.route_id) !== String(route.route_id));
        const sharedRouteRoots = () => { const roots = sharedRoutes.filter((route) => !isSharedReturnRoute(route)); return roots.length ? roots : sharedRoutes.filter((route) => !route.return_route_id || String(route.route_id).localeCompare(String(route.return_route_id)) < 0); };
        let editingSharedStopId = "";
        let editingSharedRouteId = "";
        let sharedStopDurationEdited = false;
        let sharedStopDistanceEdited = false;
        const sharedFareTypes = ["Non AC Seater", "Non AC Seater + Sleeper", "AC Seater", "AC Seater + Sleeper"];
        const selectedSharedRoute = (id) => sharedRoutes.find((route) => route.route_id === $a(id)?.value);
        const sharedFareMultiplier = (type) => ({
          "non ac seater": 1, "non ac seater + sleeper": 1.25,
          "ac seater": 1.5, "ac seater + sleeper": 1.5,
        }[String(type || "").trim().toLowerCase()] || 1);
        const calculateSharedFare = (route, type, boardingId, droppingId) => {
          const stops = route?.stops || [];
          const from = stops.findIndex((stop) => String(stop.id) === String(boardingId));
          const to = stops.findIndex((stop) => String(stop.id) === String(droppingId));
          if (from < 0 || to <= from) return null;
          const distance = stops.slice(from + 1, to + 1).reduce((sum, stop) => sum + Math.max(0, Number(stop.distance_km) || 0), 0);
          const normalFare = Math.max(10, Math.ceil((distance * 2) / 10) * 10);
          return Math.max(10, Math.ceil((normalFare * sharedFareMultiplier(type)) / 10) * 10);
        };
        const sharedFareMatrixFields = [
          ["Non AC Seater", "matrixFareNonAcSeater", "non_ac_seater"],
          ["Non AC Seater + Sleeper", "matrixFareNonAcCombo", "non_ac_seater_sleeper"],
          ["AC Seater", "matrixFareAcSeater", "ac_seater"],
          ["AC Seater + Sleeper", "matrixFareAcCombo", "ac_seater_sleeper"],
        ];
        const updateSharedFareMatrixSuggestions = () => {
          const route = selectedSharedRoute("sharedFareRoute");
          const from = $a("sharedFareBoarding")?.value;
          const to = $a("sharedFareDropping")?.value;
          for (const [type, id] of sharedFareMatrixFields) {
            const input = $a(id);
            if (input) input.value = calculateSharedFare(route, type, from, to) ?? "";
          }
          updateSharedFareLayoutPreview();
        };
        const updateSharedFareLayoutPreview = () => {
          const result = $a("sharedFareLayoutPreviewResult");
          if (!result) return;
          const readFare = (id) => Number($a(id)?.value);
          const nonAcSeater = readFare("matrixFareNonAcSeater");
          const nonAcCombo = readFare("matrixFareNonAcCombo");
          const acSeater = readFare("matrixFareAcSeater");
          const acCombo = readFare("matrixFareAcCombo");
          if (![nonAcSeater, nonAcCombo, acSeater, acCombo].every((fare) => Number.isFinite(fare) && fare >= 10)) {
            result.textContent = "Choose a route and stop pair to preview seat fares.";
            return;
          }
          const roundedSleeperFare = (base, seaterRate, sleeperRate) => Math.max(10, Math.ceil((base / seaterRate * sleeperRate) / 10) * 10);
          const nonAcSleeper = roundedSleeperFare(nonAcCombo, 1.25, 1.4);
          const acSleeper = roundedSleeperFare(acCombo, 1.5, 1.75);
          result.textContent = [
            "Non AC Seater: all seats ₹" + nonAcSeater,
            "Non AC Seater + Sleeper — double deck: lower ₹" + nonAcCombo + ", upper ₹" + nonAcSleeper + "; single deck: all sleeper ₹" + nonAcSleeper,
            "AC Seater: all seats ₹" + acSeater,
            "AC Seater + Sleeper — double deck: lower ₹" + acCombo + ", upper ₹" + acSleeper + "; single deck: all sleeper ₹" + acSleeper,
          ].join("\n");
        };
        const updateSharedFareSuggestion = () => {
          const amount = $a("sharedFareAmount");
          if (!amount) return;
          const fare = calculateSharedFare(selectedSharedRoute("sharedFareRoute"), $a("sharedFareType")?.value,
            $a("sharedFareBoarding")?.value, $a("sharedFareDropping")?.value);
          amount.value = fare === null ? "" : String(fare);
        };
        const sharedStopAtOrder = (route, order) => (route?.stops || []).find((stop) => Number(stop.stop_order) === Number(order)) || null;
        const minutesToDuration = (minutes) => {
          const value = Math.max(0, Number(minutes) || 0);
          return Math.floor(value / 60).toString().padStart(2, "0") + ":" + (value % 60).toString().padStart(2, "0");
        };
        const updateSharedStopTimeHint = () => {
          const route = selectedSharedRoute("sharedStopRoute");
          const order = Number($a("sharedStopOrder")?.value);
          const followingStop = sharedStopAtOrder(route, order);
          const isInsertion = !editingSharedStopId && order > 1 && followingStop;
          const label = $a("sharedStopDurationLabel");
          const distanceLabel = $a("sharedStopDistanceLabel");
          const hint = $a("sharedStopSplitHint");
          if (distanceLabel) distanceLabel.textContent = isInsertion ? "Total distance for this segment (km)" : "Distance from previous stop (km)";
          if (label) label.textContent = isInsertion ? "Total travel time for this segment (HH:mm)" : "Travel time from previous stop (HH:mm)";
          if (isInsertion && !sharedStopDistanceEdited && $a("sharedStopDistance")) $a("sharedStopDistance").value = Number(followingStop.distance_km || 0).toFixed(2);
          else if (!isInsertion && !editingSharedStopId && !sharedStopDistanceEdited && $a("sharedStopDistance")) $a("sharedStopDistance").value = "0";
          if (isInsertion && !sharedStopDurationEdited && $a("sharedStopDuration")) {
            $a("sharedStopDuration").value = minutesToDuration(followingStop.segment_minutes);
          } else if (!isInsertion && !editingSharedStopId && !sharedStopDurationEdited && $a("sharedStopDuration")) {
            $a("sharedStopDuration").value = "00:00";
          }
          if (!hint) return;
          if (isInsertion) {
            const totalDistanceHundredths = Math.max(0, Math.round((Number($a("sharedStopDistance")?.value) || 0) * 100));
            const firstDistanceHundredths = Math.floor(totalDistanceHundredths / 2);
            const parts = ($a("sharedStopDuration")?.value || "00:00").split(":").map(Number);
            const total = parts.length === 2 && parts.every(Number.isFinite) ? parts[0] * 60 + parts[1] : 0;
            const first = Math.floor(total / 2);
            hint.textContent = "Automatic split: " + ((firstDistanceHundredths / 100).toFixed(2)) + " + " + (((totalDistanceHundredths - firstDistanceHundredths) / 100).toFixed(2)) + " km · " + minutesToDuration(first) + " + " + minutesToDuration(total - first) + ".";
          } else {
            hint.textContent = "For an in-between stop, the entered segment distance and travel time are split evenly.";
          }
        };
        const clearSharedStopFields = () => {
          ["sharedStopName","sharedStopDistance","sharedStopDuration"].forEach((id)=>{if($a(id))$a(id).value="";});
          if($a("sharedStopDistance"))$a("sharedStopDistance").value="0";
          if($a("sharedStopDuration"))$a("sharedStopDuration").value="00:00";
          sharedStopDurationEdited = false;
          sharedStopDistanceEdited = false;
          const route=selectedSharedRoute("sharedStopRoute"),stops=route?.stops||[];
          if($a("sharedStopOrder"))$a("sharedStopOrder").value=stops.reduce((max,stop)=>Math.max(max,Number(stop.stop_order)||0),0)+1;
          updateSharedStopTimeHint();
        };
        const renderSharedStops = () => {
          const route = selectedSharedRoute("sharedStopRoute");
          const stops = route?.stops || [];
          if (!editingSharedStopId && $a("sharedStopOrder")) $a("sharedStopOrder").value = stops.reduce((max, stop) => Math.max(max, Number(stop.stop_order)||0), 0) + 1;
          if ($a("sharedStopOrder")) $a("sharedStopOrder").max = String(stops.reduce((max, stop) => Math.max(max, Number(stop.stop_order)||0), 0) + (editingSharedStopId ? 0 : 1));
          updateSharedStopTimeHint();
          fill("sharedFareRoute", sharedRouteRoots(), "route_id", (x) => x.route_name, "Select route...");
          if ($a("sharedFareRoute") && route && !$a("sharedFareRoute").value) $a("sharedFareRoute").value = (route.return_route_id ? route : sharedRoutes.find((candidate)=>String(candidate.return_route_id)===String(route.route_id)) || route).route_id;
          const listEl = $a("sharedStopsList");
          if (!listEl) return;
          listEl.replaceChildren();
          if (!stops.length) { listEl.textContent = "No stops added yet."; return; }
          stops.forEach((stop) => {
            const card = document.createElement("div");
            card.className = "shared-route-row";
            const copy = document.createElement("div");
            copy.innerHTML = "<strong></strong><span></span>";
            copy.querySelector("strong").textContent = String(stop.stop_order).padStart(2,"0") + " · " + stop.stop_name;
            const duration = Math.floor(Number(stop.segment_minutes || 0) / 60).toString().padStart(2,"0") + ":" + (Number(stop.segment_minutes || 0) % 60).toString().padStart(2,"0");
            copy.querySelector("span").textContent = "+" + Number(stop.distance_km || 0).toFixed(2) + " km · " + duration + " travel from previous stop";
            card.appendChild(copy);
            const actions = document.createElement("div"); actions.className = "shared-route-actions";
            const edit = document.createElement("button"); edit.type="button"; edit.className="row-action is-edit"; edit.textContent="Edit";
            edit.onclick = () => { editingSharedStopId=stop.id; sharedStopDurationEdited=true; sharedStopDistanceEdited=true; $a("sharedStopName").value=stop.stop_name; $a("sharedStopOrder").value=stop.stop_order; $a("sharedStopDistance").value=stop.distance_km||0; $a("sharedStopDuration").value=duration; $a("sharedStopSubmit").textContent="Save Stop"; openAdminEditor("sharedStopForm"); updateSharedStopTimeHint(); };
            const del = document.createElement("button"); del.type="button"; del.className="row-action danger is-danger"; del.textContent="Delete";
            del.onclick = async () => { if(!confirm("Delete this route stop for every operator?")) return; try { await req("rpc/app_admin_shared_route_delete_stop",{method:"POST",body:JSON.stringify({p_stop_id:stop.id})}); await recalculateSharedRouteFares(route.route_id); await finishSharedMutation("Route stop deleted."); } catch(e){msg(e.message,true);} };
            actions.append(edit,del); card.appendChild(actions); listEl.appendChild(card);
          });
        };
        const loadSharedFares = async () => {
          const route = selectedSharedRoute("sharedFareRoute");
          const type = $a("sharedFareType")?.value || sharedFareTypes[0];
          const from = $a("sharedFareBoarding"), to = $a("sharedFareDropping");
          const stops = route?.stops || [];
          if (from) fill("sharedFareBoarding", stops, "id", (s) => s.stop_order + ". " + s.stop_name, "Boarding stop...");
          if (to) fill("sharedFareDropping", stops, "id", (s) => s.stop_order + ". " + s.stop_name, "Destination stop...");
          const out = $a("sharedFaresList"); if(!out) return; out.replaceChildren();
          if(!route){out.textContent="Select a route to manage fares.";return;}
          try {
            const rows = await req("rpc/app_shared_route_list_fares",{method:"POST",body:JSON.stringify({p_route_id:route.route_id,p_bus_type:type})});
            if(!rows.length){out.textContent="No fares for this bus category yet.";return;}
            rows.forEach((fare)=>{
              const line=document.createElement("div");line.className="shared-route-row";
              const copy=document.createElement("div");copy.innerHTML="<strong></strong><span></span>";
              copy.querySelector("strong").textContent=fare.boarding_stop+" → "+fare.dropping_stop;
              copy.querySelector("span").textContent=type+" · ₹"+Number(fare.fare).toFixed(2);
              line.appendChild(copy);
              const actions=document.createElement("div");actions.className="shared-route-actions";
              const edit=document.createElement("button");edit.type="button";edit.className="row-action is-edit";edit.textContent="Edit";edit.onclick=()=>{$a("sharedFareBoarding").value=fare.boarding_stop_id;$a("sharedFareDropping").value=fare.dropping_stop_id;$a("sharedFareAmount").value=fare.fare;openAdminEditor("sharedFareForm");};
              const del=document.createElement("button");del.type="button";del.className="row-action danger is-danger";del.textContent="Delete";del.onclick=async()=>{if(!confirm("Delete this route fare for all operators?"))return;try{await req("rpc/app_admin_shared_route_delete_fare",{method:"POST",body:JSON.stringify({p_fare_id:fare.id})});await finishSharedMutation("Route fare deleted.");}catch(e){msg(e.message,true);}};
              actions.append(edit,del);line.appendChild(actions);out.appendChild(line);
            });
          } catch(e){out.textContent="Could not load route fares: "+e.message;}
        };
        const archiveSharedRouteAndReturn = async (route) => {
          await mutateSharedRoute("app_admin_shared_route_archive", {p_route_id:route.route_id});
          await finishSharedMutation(route.return_route_id ? "Route and return direction archived. Existing trips and tickets are preserved." : "Route archived. Existing trips and tickets are preserved.");
        };
        async function loadSharedCatalog() {
          const rows = await req("rpc/app_shared_route_catalog",{method:"POST",body:"{}"});
          sharedRoutes = Array.isArray(rows) ? rows : [];
          const suggestionList=$a("sharedRouteSuggestions");if(suggestionList){suggestionList.replaceChildren();sharedRoutes.forEach((route)=>{const option=document.createElement("option");option.value=route.route_name;suggestionList.appendChild(option);});}
          fill("sharedStopRoute",sharedRoutes,"route_id",(x)=>x.route_name,"Select route...");
          fill("sharedFareRoute",sharedRouteRoots(),"route_id",(x)=>x.route_name,"Select route...");
          const cards=$a("sharedRoutesList"); if(cards){cards.replaceChildren(); if(!sharedRoutes.length)cards.textContent="No routes yet. Add the first route above.";
            sharedRouteRoots().forEach((route)=>{const card=document.createElement("div");card.className="shared-route-row";const copy=document.createElement("div");copy.innerHTML="<strong></strong><span></span>";copy.querySelector("strong").textContent=route.route_name+(route.return_route_name?"  ↔  "+route.return_route_name:"");copy.querySelector("span").textContent=(route.stop_count||0)+" stops · "+Number(route.distance_km||0).toFixed(1)+" km · "+Math.floor(Number(route.segment_minutes||0)/60)+" hr "+(Number(route.segment_minutes||0)%60)+" min";card.appendChild(copy);const actions=document.createElement("div");actions.className="shared-route-actions";const edit=document.createElement("button");edit.type="button";edit.className="row-action is-edit";edit.textContent="Edit route";edit.onclick=()=>{editingSharedRouteId=route.route_id;$a("sharedRouteName").value=route.route_name;$a("sharedRouteForm").querySelector("button[type=submit]").textContent="Save Route";openAdminEditor("sharedRouteForm");};const manage=document.createElement("button");manage.type="button";manage.className="row-action is-view";manage.textContent="Manage stops";manage.onclick=()=>{document.querySelector('.admin-nav-btn[data-admin-target="stops"]')?.click();$a("sharedStopRoute").value=route.route_id;renderSharedStops();$a("sharedRouteStopsCard").scrollIntoView({behavior:"smooth",block:"start"});};const fares=document.createElement("button");fares.type="button";fares.className="row-action is-view";fares.textContent="Manage fares";fares.onclick=()=>{document.querySelector('.admin-nav-btn[data-admin-target="route-fares"]')?.click();$a("sharedFareRoute").value=route.route_id;loadSharedFares();$a("sharedRouteFaresCard").scrollIntoView({behavior:"smooth",block:"start"});};actions.append(edit,manage,fares);if(!route.return_route_id){const ret=document.createElement("button");ret.type="button";ret.className="row-action is-positive";ret.textContent="Add return";ret.onclick=async()=>{try{await req("rpc/app_admin_shared_route_create_return",{method:"POST",body:JSON.stringify({p_route_id:route.route_id})});await recalculateSharedRouteFares(route.route_id);await finishSharedMutation("Return route added and synced with reversed stops, fares, distance and travel time.");}catch(e){msg(e.message,true);}};actions.appendChild(ret);}else{const removeReturn=document.createElement("button");removeReturn.type="button";removeReturn.className="row-action is-warning";removeReturn.textContent="Remove return";removeReturn.onclick=async()=>{if(!confirm("Remove this return direction? It will be hidden from new route choices. Existing trips and tickets will be preserved."))return;try{await req("rpc/app_admin_shared_route_remove_return",{method:"POST",body:JSON.stringify({p_route_id:route.route_id})});await finishSharedMutation("Return direction removed. Existing trips and tickets are preserved.");}catch(e){msg(e.message,true);}};actions.appendChild(removeReturn);}const archive=document.createElement("button");archive.type="button";archive.className="row-action is-warning";archive.textContent=route.return_route_id?"Archive route pair":"Archive route";archive.onclick=async()=>{if(!confirm(route.return_route_id?"Archive this route and its return direction? They will be hidden from new route choices. Existing trips and tickets will be preserved.":"Archive this route? It will be hidden from new route choices. Existing trips and tickets will be preserved."))return;try{await archiveSharedRouteAndReturn(route);}catch(e){msg(e.message,true);}};actions.appendChild(archive);const permanent=document.createElement("button");permanent.type="button";permanent.className="row-action danger is-danger";permanent.textContent="Permanently delete";permanent.onclick=async()=>{if(!confirm("Permanently delete this route pair and all linked operator routes, trips, bookings and tickets? This cannot be undone."))return;if(prompt('Type DELETE to permanently remove this route and all linked records.')!=="DELETE")return;permanent.disabled=true;try{await req("rpc/app_admin_permanently_delete",{method:"POST",body:JSON.stringify({p_table_name:"app_shared_routes",p_row_id:route.route_id})});await finishSharedMutation("Route pair and its linked records were permanently deleted.");await loadAll();}catch(e){msg(e.message,true);permanent.disabled=false;}};actions.appendChild(permanent);card.appendChild(actions);cards.appendChild(card);});}
          const stopSelect=$a("sharedStopRoute"),fareSelect=$a("sharedFareRoute");
          if(stopSelect&&!stopSelect.value&&sharedRoutes.length)stopSelect.value=sharedRoutes[0].route_id;
          if(fareSelect&&!fareSelect.value&&sharedRouteRoots().length)fareSelect.value=sharedRouteRoots()[0].route_id;
          renderSharedStops(); await loadSharedFares(); updateSharedFareMatrixSuggestions();
        }
        const finishSharedMutation = async (successMessage) => {
          msg(successMessage);
          try {
            await loadSharedCatalog();
          } catch (error) {
            msg(successMessage + " The change was saved, but the list could not refresh. Reopen this section to verify it.", true);
          }
        };
        const recalculateSharedRouteFares = async (routeId) => {
          if (!routeId) return;
          await req("rpc/app_admin_recalculate_shared_route_fares", {method:"POST",body:JSON.stringify({p_route_id:routeId})});
        };
        const operatorRouteRequestDuration = (minutes) => {
          const value = Math.max(0, Number(minutes) || 0);
          return Math.floor(value / 60).toString().padStart(2, "0") + ":" + (value % 60).toString().padStart(2, "0");
        };
        const operatorRouteRequestDescription = (item) => {
          const p = item.payload || {};
          if (item.request_type === "stop") {
            const next = p.following_stop;
            const lines = ["New stop: " + (p.stop_name || "(unnamed)"), "Order " + p.stop_order + " · " + Number(p.distance_km || 0).toFixed(2) + " km · " + operatorRouteRequestDuration(p.segment_minutes)];
            if (next) lines.push("Split segment: " + Number(p.distance_km || 0).toFixed(2) + " + " + Number(next.distance_km || 0).toFixed(2) + " km · " + operatorRouteRequestDuration(p.segment_minutes) + " + " + operatorRouteRequestDuration(next.segment_minutes));
            return lines;
          }
          if (item.action === "delete") return ["Remove fare rule " + (p.fare_id || "") + (p.bus_type ? " · " + p.bus_type : "")];
          const route = sharedRoutes.find((x) => x.route_id === item.route_id);
          const boarding = (route?.stops || []).find((x) => x.id === p.boarding_stop_id)?.stop_name || "Boarding stop";
          const dropping = (route?.stops || []).find((x) => x.id === p.dropping_stop_id)?.stop_name || "Destination stop";
          return ["" + (p.bus_type || "Bus") + " · " + boarding + " → " + dropping, "Requested fare: ₹" + Number(p.fare || 0).toFixed(2)];
        };
        const loadOperatorRouteChangeRequests = async () => {
          const out = $a("operatorRouteRequestsList");
          if (!out) return;
          const count = $a("operatorRouteRequestsCount");
          if (count) count.textContent = "Loading…";
          out.textContent = "Loading operator requests…";
          try {
            const rows = await req("rpc/app_admin_list_operator_route_change_requests", {method:"POST",body:"{}"});
            out.replaceChildren();
            const requests = Array.isArray(rows) ? rows : [];
            if (count) count.textContent = requests.length === 1 ? "1 request" : `${requests.length} requests`;
            if (!requests.length) {
              const empty = document.createElement("div"); empty.className = "admin-route-requests-empty";
              const title = document.createElement("strong"); title.textContent = "You're all caught up";
              const detail = document.createElement("span"); detail.textContent = "New route and fare changes from operators will appear here.";
              empty.append(title, detail); out.appendChild(empty); return;
            }
            requests.forEach((item) => {
              const isProcessing = item.status === "processing";
              const card = document.createElement("article"); card.className = "admin-route-request-card" + (isProcessing ? " is-processing" : "");
              const copy = document.createElement("div"); copy.className = "admin-route-request-copy";
              const head = document.createElement("div"); head.className = "admin-route-request-card-head";
              const titleWrap = document.createElement("div"); titleWrap.className = "admin-route-request-title-wrap";
              const title = document.createElement("strong");
              title.textContent = item.route_name || "Route change request";
              const kind = document.createElement("span"); kind.className = "admin-route-request-kind" + (item.request_type === "stop" ? " is-stop" : " is-fare"); kind.textContent = item.request_type === "stop" ? "Stop change" : "Fare change";
              titleWrap.append(title, kind);
              const status = document.createElement("span"); status.className = "admin-route-request-status" + (isProcessing ? " is-processing" : ""); status.textContent = isProcessing ? "In review" : "Pending review";
              head.append(titleWrap, status);
              const operator = document.createElement("div"); operator.className = "admin-route-request-meta";
              const operatorName = document.createElement("strong"); operatorName.textContent = item.operator_name || "Operator";
              const operatorEmail = document.createElement("span"); operatorEmail.textContent = item.operator_email || "Email unavailable";
              const requestedAt = document.createElement("time");
              if (item.created_at) { requestedAt.dateTime = item.created_at; requestedAt.textContent = new Date(item.created_at).toLocaleString(); }
              else requestedAt.textContent = "Time unavailable";
              operator.append(operatorName, operatorEmail, requestedAt);
              const details = document.createElement("div"); details.className = "admin-route-request-details";
              operatorRouteRequestDescription(item).forEach((line) => { const detail = document.createElement("span"); detail.textContent = line; details.appendChild(detail); });
              copy.append(head, operator, details);
              if (item.review_note) { const note = document.createElement("div"); note.className = "admin-route-request-note"; note.textContent = "Previous review note: " + item.review_note; copy.appendChild(note); }
              if (isProcessing) { const busy = document.createElement("div"); busy.className = "admin-route-request-busy"; busy.textContent = "A review is already in progress. Refresh after the review lock expires to retry."; copy.appendChild(busy); }
              card.appendChild(copy);
              const actions = document.createElement("div"); actions.className = "admin-route-request-actions";
              const approve = document.createElement("button"); approve.type="button"; approve.className="row-action is-positive"; approve.textContent="Approve & apply"; approve.disabled=isProcessing;
              approve.onclick=()=>reviewOperatorRouteChange(item,"approved");
              const reject = document.createElement("button"); reject.type="button"; reject.className="row-action danger is-danger"; reject.textContent="Reject"; reject.disabled=isProcessing;
              reject.onclick=()=>reviewOperatorRouteChange(item,"rejected");
              actions.append(approve,reject); card.appendChild(actions); out.appendChild(card);
            });
          } catch (error) { if (count) count.textContent = "Unavailable"; out.textContent = "Could not load operator requests: " + error.message; }
        };
        const applyOperatorRouteChange = async (item) => {
          const p = item.payload || {};
          if (item.request_type === "stop") {
            await req("rpc/app_admin_insert_shared_route_stop", {method:"POST",body:JSON.stringify({p_route_id:item.route_id,p_stop_name:p.stop_name,p_stop_order:Number(p.stop_order),p_distance_km:Number(p.distance_km)||0,p_segment_minutes:Number(p.segment_minutes)||0,p_split_segment:!!p.following_stop,p_following_distance_km:Number(p.following_stop?.distance_km)||0,p_following_segment_minutes:Number(p.following_stop?.segment_minutes)||0})});
            await recalculateSharedRouteFares(item.route_id);
            return;
          }
          if (item.action === "delete") {
            const fares = await req("rpc/app_shared_route_list_fares", {method:"POST",body:JSON.stringify({p_route_id:item.route_id,p_bus_type:p.bus_type})});
            if (!Array.isArray(fares) || !fares.some((fare) => String(fare.id) === String(p.fare_id))) throw new Error("The requested fare rule is no longer on this route and bus type.");
            await req("rpc/app_admin_shared_route_delete_fare", {method:"POST",body:JSON.stringify({p_fare_id:p.fare_id})});
            return;
          }
          await req("rpc/app_admin_shared_route_save_fare", {method:"POST",body:JSON.stringify({p_route_id:item.route_id,p_bus_type:p.bus_type,p_boarding_stop_id:p.boarding_stop_id,p_dropping_stop_id:p.dropping_stop_id,p_fare:p.fare})});
        };
        const reviewOperatorRouteChange = async (item, decision) => {
          const out = $a("operatorRouteRequestsList");
          let claimed = false;
          let applied = false;
          try {
            const claimResult = await req("rpc/app_admin_claim_operator_route_change", {method:"POST",body:JSON.stringify({p_request_id:item.request_id})});
            if (claimResult !== true) throw new Error("This request is already being reviewed. Refresh the list.");
            claimed = true;
            if (decision === "approved") { await applyOperatorRouteChange(item); applied = true; }
            await req("rpc/app_admin_finish_operator_route_change", {method:"POST",body:JSON.stringify({p_request_id:item.request_id,p_status:decision,p_review_note:null})});
            claimed = false;
            msg(decision === "approved" ? "Operator request approved and applied." : "Operator request rejected.");
          } catch (error) {
            if (claimed && !applied) {
              try { await req("rpc/app_admin_finish_operator_route_change", {method:"POST",body:JSON.stringify({p_request_id:item.request_id,p_status:"pending",p_review_note:"Review could not be completed: " + error.message})}); } catch (_) {}
            }
            msg(applied ? "The change was applied, but request status could not be updated. Verify the route before retrying. " + error.message : "Request review failed: " + error.message + ". The request remains available for review.", true);
          }
          if (out) await loadOperatorRouteChangeRequests();
          try { await loadSharedCatalog(); } catch (_) {}
        };
        if($a("sharedStopOrder"))$a("sharedStopOrder").addEventListener("input",updateSharedStopTimeHint);
        if($a("sharedStopDistance"))$a("sharedStopDistance").addEventListener("input",()=>{sharedStopDistanceEdited=true;updateSharedStopTimeHint();});
        if($a("sharedStopDuration"))$a("sharedStopDuration").addEventListener("input",()=>{sharedStopDurationEdited=true;updateSharedStopTimeHint();});
        if($a("sharedRouteForm"))$a("sharedRouteForm").addEventListener("submit",async(e)=>{
          e.preventDefault();
          const submit=$a("sharedRouteForm").querySelector('button[type="submit"]');
          if(submit.disabled)return;
          submit.disabled=true;
          try{
            await req("rpc/app_admin_shared_route_save",{method:"POST",body:JSON.stringify({p_route_id:editingSharedRouteId||null,p_route_name:$a("sharedRouteName").value.trim()})});
            $a("sharedRouteName").value="";editingSharedRouteId="";submit.textContent="Add Route";$a("sharedRouteCancelEdit").hidden=true;
            closeAdminEditor("sharedRouteForm", false);
            await finishSharedMutation("Route saved.");
          }catch(err){msg("Could not save route: "+err.message,true);}
          finally{submit.disabled=false;}
        });
        if($a("sharedRouteCancelEdit"))$a("sharedRouteCancelEdit").addEventListener("click",()=>{editingSharedRouteId="";$a("sharedRouteName").value="";$a("sharedRouteForm").querySelector("button[type=submit]").textContent="Add Route";$a("sharedRouteCancelEdit").hidden=true;});
        if($a("sharedStopRoute"))$a("sharedStopRoute").addEventListener("change",()=>{editingSharedStopId="";clearSharedStopFields();$a("sharedStopSubmit").textContent="Add Stop";$a("sharedStopCancelEdit").hidden=true;renderSharedStops();});
        if($a("sharedFareRoute"))$a("sharedFareRoute").addEventListener("change",()=>{loadSharedFares();updateSharedFareSuggestion();});
        if($a("sharedFareType"))$a("sharedFareType").addEventListener("change",()=>{loadSharedFares();updateSharedFareSuggestion();});
        if($a("sharedFareBoarding"))$a("sharedFareBoarding").addEventListener("change",updateSharedFareSuggestion);
        if($a("sharedFareDropping"))$a("sharedFareDropping").addEventListener("change",updateSharedFareSuggestion);
        ["sharedFareRoute","sharedFareBoarding","sharedFareDropping"].forEach((id)=>$a(id)?.addEventListener("change",updateSharedFareMatrixSuggestions));
        ["matrixFareNonAcSeater","matrixFareNonAcCombo","matrixFareAcSeater","matrixFareAcCombo"].forEach((id)=>$a(id)?.addEventListener("input",updateSharedFareLayoutPreview));
        if($a("sharedStopCancelEdit"))$a("sharedStopCancelEdit").addEventListener("click",()=>{editingSharedStopId="";clearSharedStopFields();$a("sharedStopSubmit").textContent="Add Stop";$a("sharedStopCancelEdit").hidden=true;});
        if($a("sharedStopForm"))$a("sharedStopForm").addEventListener("submit",async(e)=>{
          e.preventDefault();
          const submit=$a("sharedStopSubmit");
          if(submit.disabled)return;
          submit.disabled=true;
          const route=selectedSharedRoute("sharedStopRoute");
          const order=Number($a("sharedStopOrder").value);
          const followingStop=!editingSharedStopId&&order>1?sharedStopAtOrder(route,order):null;
          const durationParts=$a("sharedStopDuration").value.split(":").map(Number);
          const totalMinutes=durationParts[0]*60+durationParts[1];
          const insertedMinutes=followingStop?Math.floor(totalMinutes/2):totalMinutes;
          const followingMinutes=followingStop?totalMinutes-insertedMinutes:0;
          const totalDistanceHundredths=Math.max(0,Math.round((Number($a("sharedStopDistance").value)||0)*100));
          const insertedDistance=followingStop?Math.floor(totalDistanceHundredths/2)/100:totalDistanceHundredths/100;
          const followingDistance=followingStop?(totalDistanceHundredths-Math.floor(totalDistanceHundredths/2))/100:0;
          const payload={p_route_id:$a("sharedStopRoute").value,p_stop_id:editingSharedStopId||null,p_stop_name:$a("sharedStopName").value.trim(),p_stop_order:order,p_distance_km:insertedDistance,p_segment_minutes:insertedMinutes,p_arrival_time:null,p_departure_time:null};
          try{
            if(followingStop){
              await req("rpc/app_admin_insert_shared_route_stop",{method:"POST",body:JSON.stringify({p_route_id:route.route_id,p_stop_name:payload.p_stop_name,p_stop_order:order,p_distance_km:payload.p_distance_km,p_segment_minutes:insertedMinutes,p_split_segment:true,p_following_distance_km:followingDistance,p_following_segment_minutes:followingMinutes})});
            } else await req("rpc/app_admin_shared_route_save_stop",{method:"POST",body:JSON.stringify(payload)});
            await recalculateSharedRouteFares(route.route_id);
            editingSharedStopId="";clearSharedStopFields();submit.textContent="Add Stop";$a("sharedStopCancelEdit").hidden=true;
            closeAdminEditor("sharedStopForm", false);
            await finishSharedMutation(followingStop?"Route stop saved. Distance and travel time split evenly across both segments.":"Route stop saved.");
          }catch(err){msg("Could not save route stop: "+err.message,true);}
          finally{submit.disabled=false;}
        });
        if($a("sharedFareForm"))$a("sharedFareForm").addEventListener("submit",async(e)=>{
          e.preventDefault();
          const submit=$a("sharedFareForm").querySelector('button[type="submit"]');
          if(submit.disabled)return;
          submit.disabled=true;
          try{
            const amount=Number($a("sharedFareAmount").value);
            if(!Number.isFinite(amount)||amount<10||amount%10!==0)throw new Error("Fare must be at least ₹10 and a multiple of ₹10.");
            await req("rpc/app_admin_shared_route_save_fare",{method:"POST",body:JSON.stringify({p_route_id:$a("sharedFareRoute").value,p_bus_type:$a("sharedFareType").value,p_boarding_stop_id:$a("sharedFareBoarding").value,p_dropping_stop_id:$a("sharedFareDropping").value,p_fare:amount})});
            $a("sharedFareAmount").value="";
            closeAdminEditor("sharedFareForm", false);
            await finishSharedMutation("Route fare saved for every operator.");
          }catch(err){msg("Could not save fare: "+err.message,true);}
          finally{submit.disabled=false;}
        });
        if ($a("saveSharedFareMatrix")) $a("saveSharedFareMatrix").addEventListener("click", async () => {
          const button = $a("saveSharedFareMatrix");
          const route = selectedSharedRoute("sharedFareRoute");
          const boarding = $a("sharedFareBoarding")?.value;
          const dropping = $a("sharedFareDropping")?.value;
          if (!route || !boarding || !dropping) { msg("Choose a route, boarding stop, and destination stop first.", true); return; }
          const fares = {};
          for (const [, id, key] of sharedFareMatrixFields) {
            const amount = Number($a(id)?.value);
            if (!Number.isFinite(amount) || amount < 10 || amount % 10 !== 0) { msg("Every fare must be at least ₹10 and a multiple of ₹10.", true); return; }
            fares[key] = amount;
          }
          button.disabled = true;
          try {
            await req("rpc/app_admin_save_shared_route_fare_matrix", {method:"POST",body:JSON.stringify({p_route_id:route.route_id,p_boarding_stop_id:boarding,p_dropping_stop_id:dropping,p_fares:fares})});
            await loadSharedFares();
            msg("All four category fares saved; return fares and upcoming trip fares were updated too.");
          } catch (error) { msg("Could not save fare matrix: " + error.message, true); }
          finally { button.disabled = false; }
        });
        function closeBusOnboardingReview() {
          setBusOnboardingView("landing");
          $a("busDetailsContent").replaceChildren();
        }
        function setBusOnboardingView(view) {
          const screens = { landing:"busOnboardingLanding", form:"busOnboardingFormScreen", details:"busDetailsScreen" };
          Object.entries(screens).forEach(([name,id]) => { const screen=$a(id); if(screen) screen.hidden=name!==view; });
        }
        function setConductorView(view) {
          const screens = { landing:"conductorOnboardingLanding", details:"conductorDetailsScreen", edit:"conductorEditScreen" };
          Object.entries(screens).forEach(([name,id]) => { const screen=$a(id); if(screen) screen.hidden=name!==view; });
        }
        function setCorrectionNotice(form,id,fields,note,labels) {
          let banner=form?.querySelector("#"+id);
          if(fields===null){banner?.remove();return;}
          if(!banner){banner=document.createElement("div");banner.id=id;banner.className="operator-onboarding-review-status";form.prepend(banner);}
          const names=[...fields].map((key)=>labels[key]||key);
          banner.textContent=["Objection Marked",names.length?"Update only: "+names.join(", "):"No fields were selected for correction.",note].filter(Boolean).join(" · ");
        }
        function parseFleetReviewNote(value) {
          const raw=String(value||"");
          if(!raw.startsWith("BT_REVIEW_V1:"))return {fields:[],note:raw};
          try { const parsed=JSON.parse(raw.slice("BT_REVIEW_V1:".length));return {fields:Array.isArray(parsed.fields)?parsed.fields:[],note:String(parsed.note||"")}; }
          catch { return {fields:[],note:raw}; }
        }
        function syncConductorCorrectionAccess() {
          const form=$a("conductorEditForm");if(!form)return;
          const allowed=conductorCorrectionFields,fieldKeys={conductorEditName:"crew_name",conductorEditStaffCode:"staff_code",conductorEditEmail:"email",conductorEditPhone:"phone",conductorEditDateOfBirth:"date_of_birth",conductorEditCurrentAddress:"current_address",conductorEditEmergencyName:"emergency_contact_name",conductorEditEmergencyRelation:"emergency_contact_relationship",conductorEditEmergencyPhone:"emergency_contact_phone",conductorEditLicenseNumber:"conductor_license_number",conductorEditLicenseAuthority:"conductor_license_authority",conductorEditLicenseValidUntil:"conductor_license_valid_until",conductorEditBadgeNumber:"conductor_badge_number"};
          form.querySelectorAll("input,select,textarea").forEach((field)=>{const key=fieldKeys[field.id];field.disabled=allowed!==null&&(!key||!allowed.has(key));});
          const labels={crew_name:"Conductor name",staff_code:"Staff ID",email:"Email",phone:"Phone number",date_of_birth:"Date of birth",current_address:"Current address",emergency_contact_name:"Emergency contact name",emergency_contact_relationship:"Emergency contact relationship",emergency_contact_phone:"Emergency contact phone",conductor_license_number:"Conductor licence number",conductor_license_authority:"Licence issuing authority",conductor_license_valid_until:"Licence validity",conductor_badge_number:"Badge number"};
          setCorrectionNotice(form,"conductorCorrectionNotice",allowed,conductorCorrectionNote,labels);
        }
        function closeConductorReview() {
          setConductorView("landing");
          $a("conductorDetailsContent")?.replaceChildren();
        }
        function isReviewFieldFilled(value) {
          if(value===null||value===undefined)return false;
          if(Array.isArray(value))return value.length>0;
          return typeof value==="string"?value.trim().length>0:true;
        }
        function operatorOnboardingDocument(record,type) {
          return (Array.isArray(record?.documents)?record.documents:[]).find((item)=>String(item?.type||item?.doc_type||"").trim()===type)||null;
        }
        function onboardingDocumentPath(doc) {
          return String(doc?.path||doc?.storage_path||doc?.file_path||"").trim();
        }
        function createInlineReviewChecklist(fields,target) {
          const rows=[...(target?.querySelectorAll("[data-review-key]")||[])];
          const reviewable=(fields||[]).map((field)=>({...field,row:rows.find((row)=>row.dataset.reviewKey===field.key)})).filter((field)=>field.row);
          const decisions=new Map(reviewable.map((field)=>[field.key,null]));
          const documentReviewCallbacks=new Map();
          const progress=document.createElement("small");progress.className="admin-review-field-progress";progress.textContent="0 of "+reviewable.length+" fields reviewed";progress.title="Mark every provided or missing field as correct or flag it for an objection.";
          let changeHandler=()=>{};
          const snapshot=()=>{const changes=reviewable.filter((field)=>decisions.get(field.key)==="objection").map((field)=>field.key),reviewed=reviewable.filter((field)=>decisions.get(field.key)!==null).length;return {complete:reviewable.length>0&&reviewed===reviewable.length,allVerified:reviewable.length>0&&reviewable.every((field)=>decisions.get(field.key)==="verified"),changes,reviewed,total:reviewable.length};};
          for(const field of reviewable){
            const row=field.row;row.classList.add("admin-review-inline-field");
            const actions=document.createElement("div");actions.className="admin-review-field-actions admin-review-field-actions--inline";
            let awaitingDocumentReview=Boolean(field.reviewRequired);
            const status=document.createElement("small");status.className="admin-review-field-state";status.textContent=awaitingDocumentReview?"Open document before review":"Response needed";
            const verified=makeFleetRowAction("verify","Mark "+field.label+" correct");verified.classList.add("admin-review-field-choice");verified.setAttribute("aria-pressed","false");
            const objection=makeFleetRowAction("objection","Flag "+field.label+" for changes");objection.classList.add("admin-review-field-choice");objection.setAttribute("aria-pressed","false");
            verified.hidden=awaitingDocumentReview;objection.hidden=awaitingDocumentReview;
            documentReviewCallbacks.set(field.key,()=>{if(!awaitingDocumentReview)return;awaitingDocumentReview=false;verified.hidden=false;objection.hidden=false;status.textContent="Document reviewed · response needed";const result=snapshot();changeHandler(result);});
            const setDecision=(decision)=>{const next=decisions.get(field.key)===decision?null:decision;decisions.set(field.key,next);row.classList.toggle("admin-review-inline-verified",next==="verified");row.classList.toggle("admin-review-inline-objection",next==="objection");verified.classList.toggle("is-selected",next==="verified");objection.classList.toggle("is-selected",next==="objection");verified.setAttribute("aria-pressed",String(next==="verified"));objection.setAttribute("aria-pressed",String(next==="objection"));status.textContent=next==="verified"?"Marked correct":next==="objection"?"Flagged for changes":field.reviewRequired?"Document reviewed · response needed":"Response needed";const result=snapshot();progress.textContent=result.reviewed+" of "+result.total+" fields reviewed";changeHandler(result);};
            verified.onclick=()=>setDecision("verified");objection.onclick=()=>setDecision("objection");
            actions.append(status,verified,objection);row.appendChild(actions);
          }
          return {progress,snapshot,markReviewed(key){documentReviewCallbacks.get(key)?.();},onChange(handler){changeHandler=typeof handler==="function"?handler:()=>{};const result=snapshot();progress.textContent=result.reviewed+" of "+result.total+" fields reviewed";changeHandler(result);}};
        }
        function openConductorReview(conductor) {
          if((conductor.onboarding_status||"approved")==="needs_changes"){openConductorEdit(conductor);return;}
          setConductorView("details");
          $a("conductorDetailsTitle").textContent=(conductor.crew_name||"Conductor")+" · Details";
          const content=$a("conductorDetailsContent");content.replaceChildren();
          const state=conductor.onboarding_status||"approved",review=parseFleetReviewNote(conductor.review_note);
          const statusCard=document.createElement("div");statusCard.className="operator-onboarding-review-status";
          const statusTop=document.createElement("div");statusTop.className="operator-onboarding-review-status__top";
          const pill=document.createElement("strong");pill.textContent=state==="needs_changes"?"Objection Marked":state==="pending_review"?"Pending review":conductor.active?"Verified · Active":"Verified · Inactive";pill.className=state==="approved"?"is-verified":state==="pending_review"?"is-pending":"";statusTop.appendChild(pill);
          const changed=document.createElement("time"),changedAt=conductor.reviewed_at||conductor.submitted_at;if(changedAt)changed.textContent=(conductor.reviewed_at?"Last reviewed ":"Submitted ")+new Date(changedAt).toLocaleString();statusTop.appendChild(changed);statusCard.appendChild(statusTop);
          if(review.note||review.fields.length){const remark=document.createElement("div"),label=document.createElement("strong"),note=document.createElement("span"),labels={crew_name:"Conductor name",email:"Email",phone:"Phone number",staff_code:"Staff ID",date_of_birth:"Date of birth",current_address:"Current address",emergency_contact_name:"Emergency contact name",emergency_contact_relationship:"Emergency contact relationship",emergency_contact_phone:"Emergency contact phone",conductor_license_number:"Conductor licence number",conductor_license_authority:"Licence issuing authority",conductor_license_valid_until:"Licence validity",conductor_badge_number:"Badge number"};remark.className="operator-review-remark";label.textContent=review.fields.length?"Requested corrections":"Admin remark";note.textContent=[review.fields.map((key)=>labels[key]||key).join(", "),review.note].filter(Boolean).join(" · ");remark.append(label,note);statusCard.appendChild(remark);}
          content.appendChild(statusCard);
          const group=document.createElement("section");group.className="operator-onboarding-detail-group";const heading=document.createElement("h4");heading.textContent="Conductor profile";group.appendChild(heading);
          const grid=document.createElement("dl");grid.className="operator-onboarding-detail-grid";
          [["crew_name","Conductor name",conductor.crew_name],["staff_code","Staff ID",conductor.staff_code],["email","Email",conductor.email],["phone","Phone number",conductor.phone],["date_of_birth","Date of birth",conductor.date_of_birth],["current_address","Current address",conductor.current_address],["emergency_contact_name","Emergency contact name",conductor.emergency_contact_name],["emergency_contact_relationship","Emergency contact relationship",conductor.emergency_contact_relationship],["emergency_contact_phone","Emergency contact phone",conductor.emergency_contact_phone],["conductor_license_number","Conductor licence number",conductor.conductor_license_number],["conductor_license_authority","Licence issuing authority",conductor.conductor_license_authority],["conductor_license_valid_until","Licence valid through",conductor.conductor_license_valid_until],["conductor_badge_number","Badge number",conductor.conductor_badge_number],[null,"Operator",conductor.operator_name],[null,"Assigned bus",conductor.bus_name?conductor.bus_name+(conductor.bus_number?" · "+conductor.bus_number:""):"Unassigned"],[null,"Access",conductor.active?"Active":"Inactive"]].forEach(([key,label,value])=>{const item=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");item.className="operator-onboarding-detail-item";if(key)item.dataset.reviewKey=key;dt.textContent=label;const shown=value==null?"":String(value).trim();dd.textContent=shown||"Not provided";if(!shown)dd.classList.add("is-missing");item.append(dt,dd);grid.appendChild(item);});
          group.appendChild(grid);content.appendChild(group);
          const actions=document.createElement("div");actions.className="operator-onboarding-actions";
          const canReview=["pending_review","needs_changes"].includes(state);
          if(canReview){
            const checklist=createInlineReviewChecklist([
              {key:"crew_name",label:"Conductor name",value:conductor.crew_name},{key:"staff_code",label:"Staff ID",value:conductor.staff_code},{key:"email",label:"Email",value:conductor.email},{key:"phone",label:"Phone number",value:conductor.phone},
              {key:"date_of_birth",label:"Date of birth",value:conductor.date_of_birth},{key:"current_address",label:"Current address",value:conductor.current_address},{key:"emergency_contact_name",label:"Emergency contact name",value:conductor.emergency_contact_name},{key:"emergency_contact_relationship",label:"Emergency contact relationship",value:conductor.emergency_contact_relationship},{key:"emergency_contact_phone",label:"Emergency contact phone",value:conductor.emergency_contact_phone},
              {key:"conductor_license_number",label:"Conductor licence number",value:conductor.conductor_license_number},{key:"conductor_license_authority",label:"Licence issuing authority",value:conductor.conductor_license_authority},{key:"conductor_license_valid_until",label:"Licence valid through",value:conductor.conductor_license_valid_until},{key:"conductor_badge_number",label:"Badge number",value:conductor.conductor_badge_number}
            ],content);
            const note=document.createElement("textarea");note.className="operator-review-note-input admin-review-objection-note";note.placeholder="Add a short objection note for the operator";note.maxLength=500;note.setAttribute("aria-label","Objection note");note.hidden=true;group.appendChild(note);
            const verify=makeFleetRowAction("verify","Verify conductor");verify.disabled=true;
            verify.onclick=async()=>{if(!checklist.snapshot().allVerified)return;if(!confirm("Verify this conductor? The profile will remain inactive until access is enabled."))return;verify.disabled=true;try{await req("rpc/app_admin_review_conductor_onboarding",{method:"POST",body:JSON.stringify({p_crew_id:conductor.id,p_status:"approved",p_review_note:null})});closeConductorReview();msg("Conductor verified. Enable its Active toggle when it is ready for duty.");await loadAll();}catch(error){msg("Could not verify conductor: "+error.message,true);verify.disabled=false;}};
            const objection=makeFleetRowAction("objection","Objection");objection.disabled=true;
            objection.onclick=async()=>{const result=checklist.snapshot(),remark=note.value.trim();if(!result.complete||!result.changes.length||!remark)return;objection.disabled=true;try{await req("rpc/app_admin_review_conductor_onboarding",{method:"POST",body:JSON.stringify({p_crew_id:conductor.id,p_status:"needs_changes",p_review_note:"BT_REVIEW_V1:"+JSON.stringify({fields:result.changes,note:remark})})});closeConductorReview();msg("Conductor correction request sent to the operator.");await loadAll();}catch(error){msg("Could not request conductor changes: "+error.message,true);objection.disabled=false;}};
            const syncActions=(result)=>{note.hidden=result.changes.length===0;verify.disabled=!result.allVerified;objection.disabled=!(result.complete&&result.changes.length>0&&note.value.trim());};
            checklist.onChange(syncActions);note.addEventListener("input",()=>syncActions(checklist.snapshot()));
            actions.append(checklist.progress,verify,objection);content.appendChild(actions);
          }else{const edit=makeFleetRowAction("edit","Edit conductor");edit.onclick=()=>openConductorEdit(conductor);actions.appendChild(edit);content.appendChild(actions);}
        }
        function setConductorEditStep(step) {
          const form=$a("conductorEditForm");if(!form)return;
          conductorEditStep=Math.max(1,Math.min(3,step));
          form.querySelectorAll("[data-conductor-step]").forEach((panel)=>{panel.hidden=Number(panel.dataset.conductorStep)!==conductorEditStep;});
          form.querySelectorAll("[data-conductor-step-indicator]").forEach((item)=>{if(Number(item.dataset.conductorStepIndicator)===conductorEditStep)item.setAttribute("aria-current","step");else item.removeAttribute("aria-current");});
          $a("conductorEditStepBack").hidden=conductorEditStep===1;$a("conductorEditStepNext").hidden=conductorEditStep===3;$a("conductorEditStepSubmit").hidden=conductorEditStep!==3;
          form.querySelector(`[data-conductor-step="${conductorEditStep}"]`)?.scrollIntoView({behavior:"smooth",block:"nearest"});
        }
        function validateConductorEditStep() {
          const form=$a("conductorEditForm"),panel=form?.querySelector(`[data-conductor-step="${conductorEditStep}"]`);if(!form||!panel)return false;
          for(const field of panel.querySelectorAll("input[required],select[required]"))if(!field.disabled&&!field.reportValidity())return false;
          if(conductorEditStep===2){const name=$a("conductorEditEmergencyName").value.trim(),phone=$a("conductorEditEmergencyPhone").value.trim();if(Boolean(name)!==Boolean(phone)){msg("Enter both the emergency contact name and phone.",true);return false;}}
          if(conductorEditStep===3){const number=$a("conductorEditLicenseNumber").value.trim(),authority=$a("conductorEditLicenseAuthority").value.trim();if(Boolean(number)!==Boolean(authority)){msg("Enter both the conductor licence number and issuing authority.",true);return false;}}
          return true;
        }
        function openConductorEdit(conductor) {
          editingConductorId=conductor.id;
          const isCorrection=(conductor.onboarding_status||"approved")==="needs_changes",review=parseFleetReviewNote(conductor.review_note);
          conductorCorrectionFields=isCorrection?new Set(review.fields):null;conductorCorrectionNote=isCorrection?review.note:"";
          $a("conductorEditScreen").querySelector("h3").textContent=isCorrection?"Objection Marked · Update conductor":"Edit conductor";
          $a("conductorEditName").value=conductor.crew_name||"";
          $a("conductorEditStaffCode").value=conductor.staff_code||"";
          $a("conductorEditEmail").value=conductor.email||"";
          $a("conductorEditPhone").value=conductor.phone||"";
          $a("conductorEditDateOfBirth").value=conductor.date_of_birth||"";
          $a("conductorEditCurrentAddress").value=conductor.current_address||"";
          $a("conductorEditEmergencyName").value=conductor.emergency_contact_name||"";
          $a("conductorEditEmergencyRelation").value=conductor.emergency_contact_relationship||"";
          $a("conductorEditEmergencyPhone").value=conductor.emergency_contact_phone||"";
          $a("conductorEditLicenseNumber").value=conductor.conductor_license_number||"";
          $a("conductorEditLicenseAuthority").value=conductor.conductor_license_authority||"";
          $a("conductorEditLicenseValidUntil").value=conductor.conductor_license_valid_until||"";
          $a("conductorEditBadgeNumber").value=conductor.conductor_badge_number||"";
          syncConductorCorrectionAccess();
          setConductorEditStep(1);
          setConductorView("edit");
          $a("conductorEditForm")?.querySelector("input:not(:disabled),select:not(:disabled),textarea:not(:disabled)")?.focus();
        }
        $a("conductorDetailsBack")?.addEventListener("click",closeConductorReview);
        $a("conductorEditBack")?.addEventListener("click",()=>setConductorView("landing"));
        $a("conductorEditStepBack")?.addEventListener("click",()=>setConductorEditStep(conductorEditStep-1));
        $a("conductorEditStepNext")?.addEventListener("click",()=>{if(validateConductorEditStep())setConductorEditStep(conductorEditStep+1);});
        $a("conductorEditForm")?.addEventListener("submit",(event)=>{if(conductorEditStep<3){event.preventDefault();event.stopImmediatePropagation();if(validateConductorEditStep())setConductorEditStep(conductorEditStep+1);}},true);
        $a("conductorEditForm")?.addEventListener("submit",async(event)=>{
          event.preventDefault();
          const button=$a("conductorEditForm").querySelector("button[type=submit]");
          if(!editingConductorId)return;
          if(!validateConductorEditStep())return;
          const requiredConductorFields=[$a("conductorEditName"),$a("conductorEditEmail")];
          if(requiredConductorFields.some((field)=>!field.checkValidity())){setConductorEditStep(1);requiredConductorFields.find((field)=>!field.checkValidity())?.reportValidity();return;}
          const emergencyName=$a("conductorEditEmergencyName").value.trim(),emergencyPhone=$a("conductorEditEmergencyPhone").value.trim();
          const licenseNumber=$a("conductorEditLicenseNumber").value.trim(),licenseAuthority=$a("conductorEditLicenseAuthority").value.trim();
          if(Boolean(emergencyName)!==Boolean(emergencyPhone)){msg("Enter both the emergency contact name and phone.",true);return;}
          if(Boolean(licenseNumber)!==Boolean(licenseAuthority)){msg("Enter both the conductor licence number and issuing authority.",true);return;}
          button.disabled=true;
          try{await req("rpc/app_admin_update_conductor",{method:"POST",body:JSON.stringify({p_crew_id:editingConductorId,p_crew_name:$a("conductorEditName").value.trim(),p_email:$a("conductorEditEmail").value.trim(),p_phone:$a("conductorEditPhone").value.trim()||null,p_staff_code:$a("conductorEditStaffCode").value.trim()||null,p_date_of_birth:$a("conductorEditDateOfBirth").value||null,p_current_address:$a("conductorEditCurrentAddress").value.trim()||null,p_emergency_contact_name:$a("conductorEditEmergencyName").value.trim()||null,p_emergency_contact_relationship:$a("conductorEditEmergencyRelation").value.trim()||null,p_emergency_contact_phone:$a("conductorEditEmergencyPhone").value.trim()||null,p_conductor_license_number:$a("conductorEditLicenseNumber").value.trim()||null,p_conductor_license_authority:$a("conductorEditLicenseAuthority").value.trim()||null,p_conductor_license_valid_until:$a("conductorEditLicenseValidUntil").value||null,p_conductor_badge_number:$a("conductorEditBadgeNumber").value.trim()||null})});msg("Conductor details saved and returned to pending review.");editingConductorId=null;setConductorView("landing");await loadAll();}
          catch(error){msg("Could not update conductor: "+error.message,true);}
          finally{button.disabled=false;}
        });
        function setAdminBusFormStep(step) {
          const form=$a("currentBusForm");if(!form)return;
          adminBusFormStep=Math.max(1,Math.min(3,step));
          form.querySelectorAll("[data-bus-step]").forEach((panel)=>{panel.hidden=Number(panel.dataset.busStep)!==adminBusFormStep;});
          form.querySelectorAll("[data-bus-step-indicator]").forEach((item)=>{if(Number(item.dataset.busStepIndicator)===adminBusFormStep)item.setAttribute("aria-current","step");else item.removeAttribute("aria-current");});
          $a("currentBusStepBack").hidden=adminBusFormStep===1;
          $a("currentBusStepNext").hidden=adminBusFormStep===3;
          $a("currentBusStepSubmit").hidden=adminBusFormStep!==3;
          form.querySelector(`[data-bus-step="${adminBusFormStep}"]`)?.scrollIntoView({behavior:"smooth",block:"nearest"});
        }
        function syncCurrentBusCorrectionAccess() {
          const form=$a("currentBusForm");if(!form)return;
          const allowed=currentBusCorrectionFields;
          const fieldKeys={currentBusOperator:null,currentBusName:"bus_name",currentBusNumber:"bus_number",currentBusRegisteredOwner:"registered_owner_name",currentBusManufacturer:"manufacturer",currentBusModel:"model",currentBusManufactureYear:"manufacture_year",currentBusAcType:"bus_type",currentBusSingleSeatType:"bus_type",currentBusLowerSeatType:"bus_type",currentBusUpperSeatType:"bus_type",currentBusType:"bus_type",currentBusLayout:"seat_layout",currentBusSingleLayout:"seat_layout",currentBusLowerLayout:"seat_layout",currentBusUpperLayout:"seat_layout",currentBusSingleCount:"total_seats",currentBusLowerSeats:"total_seats",currentBusUpperBerths:"total_seats",currentBusSeats:"total_seats"};
          form.querySelectorAll("input,select,textarea").forEach((field)=>{
            let key=fieldKeys[field.id];
            for(const attribute of ["busDocumentNumber","busValidFrom","busValidTo","busDocument"])if(field.dataset[attribute])key=field.dataset[attribute];
            field.disabled=allowed!==null&&(!key||!allowed.has(key));
          });
          const labels={bus_name:"Bus name",bus_number:"RC registration number",bus_type:"Bus type",seat_layout:"Seat layout",total_seats:"Seat capacity",manufacturer:"Manufacturer",model:"Model",manufacture_year:"Manufacturing year",registered_owner_name:"Registered owner name",registration_certificate:"RC document",permit:"Vehicle permit",road_tax:"Road tax receipt",insurance:"Insurance certificate",fitness:"Fitness certificate",puc:"PUC document"};
          setCorrectionNotice(form,"currentBusCorrectionNotice",allowed,currentBusCorrectionNote,labels);
        }
        function validateAdminBusFormStep() {
          const panel=$a("currentBusForm")?.querySelector(`[data-bus-step="${adminBusFormStep}"]`);
          if(!panel)return false;
          for(const field of panel.querySelectorAll("input[required],select[required]"))if(!field.disabled&&!field.closest("[hidden]")&&!field.reportValidity())return false;
          if(adminBusFormStep===2){
            const total=Number($a("currentBusSeats").value);
            if(!Number.isInteger(total)||total<1||total>100){msg("Enter a valid seat or berth count. Total capacity must be 1 to 100.",true);return false;}
          }
          return true;
        }
        function closeBusOnboardingForm(reset=true) {
          const form=$a("currentBusForm");
          if(reset) form?.reset();
          editingBusRecordId=null;
          currentBusSavedDocuments=[];
          currentBusCorrectionFields=null;currentBusCorrectionNote="";syncCurrentBusCorrectionAccess();
          $a("currentBusOperator")?.querySelectorAll("[data-bus-inactive-operator]").forEach((option)=>option.remove());
          if(form){form.querySelector('button[type="submit"]').textContent="Add Bus";form.querySelectorAll("[data-bus-document]").forEach((input)=>{input.value="";});}
          renderCurrentBusDocuments();
          updateAdminBusLayouts();
          setAdminBusFormStep(1);
          setBusOnboardingView("landing");
        }
        $a("openCurrentBusForm")?.addEventListener("click",()=>{
          editingBusRecordId=null;currentBusSavedDocuments=[];currentBusOnboardingStatus="pending_review";$a("currentBusForm")?.reset();
          currentBusCorrectionFields=null;currentBusCorrectionNote="";syncCurrentBusCorrectionAccess();
          $a("busFormScreenTitle").textContent="Register Bus";
          $a("currentBusForm").querySelector('button[type="submit"]').textContent="Add Bus";
          renderCurrentBusDocuments();updateAdminBusLayouts();setAdminBusFormStep(1);setBusOnboardingView("form");$a("busOnboardingFormBack")?.focus();
        });
        $a("currentBusStepBack")?.addEventListener("click",()=>setAdminBusFormStep(adminBusFormStep-1));
        $a("currentBusStepNext")?.addEventListener("click",()=>{if(validateAdminBusFormStep())setAdminBusFormStep(adminBusFormStep+1);});
        $a("currentBusForm")?.addEventListener("submit",(event)=>{if(adminBusFormStep<3){event.preventDefault();event.stopImmediatePropagation();if(validateAdminBusFormStep())setAdminBusFormStep(adminBusFormStep+1);}},true);
        $a("busOnboardingFormBack")?.addEventListener("click",()=>closeBusOnboardingForm(true));
        $a("cancelCurrentBusForm")?.addEventListener("click",()=>closeBusOnboardingForm(true));
        $a("busDetailsBack")?.addEventListener("click",closeBusOnboardingReview);
        function openAdminBusEdit(bus) {
          editingBusRecordId=bus.id;
          currentBusOnboardingStatus=bus.onboarding_status||(bus.active?"approved":"pending_review");
          const isCorrection=currentBusOnboardingStatus==="needs_changes",review=parseFleetReviewNote(bus.review_note);
          currentBusCorrectionFields=isCorrection?new Set(review.fields):null;currentBusCorrectionNote=isCorrection?review.note:"";
          $a("busFormScreenTitle").textContent=(bus.bus_name||"Bus")+(isCorrection?" · Objection Marked":" · Update details");
          currentBusSavedDocuments=Array.isArray(bus.app_bus_documents)?bus.app_bus_documents.map((doc)=>({...doc,type:doc.doc_type})):[];
          $a("currentBusStepSubmit").textContent="Update Bus";
          const operatorSelect=$a("currentBusOperator");
          operatorSelect.querySelectorAll("[data-bus-inactive-operator]").forEach((option)=>option.remove());
          if(bus.operator_id&&!Array.from(operatorSelect.options).some((option)=>option.value===bus.operator_id)){
            const operator=operators.find((item)=>item.id===bus.operator_id),option=document.createElement("option");option.value=bus.operator_id;option.textContent=(operator?.operator_name||"Operator")+" · inactive";option.dataset.busInactiveOperator="true";operatorSelect.appendChild(option);
          }
          operatorSelect.value=bus.operator_id||"";
          $a("currentBusName").value=bus.bus_name||"";
          $a("currentBusNumber").value=bus.bus_number||"";
          $a("currentBusRegisteredOwner").value=bus.registered_owner_name||"";
          $a("currentBusManufacturer").value=bus.manufacturer||"";
          $a("currentBusModel").value=bus.model||"";
          $a("currentBusManufactureYear").value=bus.manufacture_year||"";
          const savedType=String(bus.bus_type||"Non AC Seater"),savedSleeper=savedType.toLowerCase().includes("sleeper"),savedMixed=savedType.toLowerCase().includes("seater + sleeper");
          $a("currentBusAcType").value=savedType.toLowerCase().startsWith("ac ")?"AC":"Non AC";
          $a("currentBusSingleSeatType").value=savedSleeper?"Sleeper berths":"Chair seats";
          $a("currentBusLowerSeatType").value=savedSleeper&&!savedMixed?"Sleeper berths":"Chair seats";
          $a("currentBusUpperSeatType").value=savedSleeper?"Sleeper berths":"Chair seats";
          $a("currentBusForm").querySelectorAll("[data-bus-document-row]").forEach((row)=>{const type=row.dataset.busDocumentRow,doc=currentBusSavedDocuments.find((item)=>item.type===type);row.querySelector(`[data-bus-document-number="${type}"]`).value=doc?.document_number||"";row.querySelector(`[data-bus-valid-from="${type}"]`).value=doc?.valid_from||"";row.querySelector(`[data-bus-valid-to="${type}"]`).value=doc?.valid_to||"";});
          $a("currentBusForm").querySelectorAll("[data-bus-document]").forEach((input)=>{input.value="";const fileName=$a("currentBusForm").querySelector(`[data-bus-file-name="${input.dataset.busDocument}"]`);if(fileName)fileName.textContent="No new file selected";});
          const savedLayout=bus.seat_layout||"2x2";
          if(savedLayout.startsWith("single_deck:")){$a("currentBusLayout").value="Single decker";$a("currentBusSingleLayout").value=savedLayout.split(":")[1]||"2x2";}
          else if(savedLayout.startsWith("double_deck:")){const parts=savedLayout.split(":");$a("currentBusLayout").value="Double decker";$a("currentBusLowerLayout").value=parts[1]||"2x2";$a("currentBusUpperLayout").value=parts[2]||"2x2";$a("currentBusLowerSeats").value=parts[3]||Math.ceil((bus.total_seats||40)/2);$a("currentBusUpperBerths").value=parts[4]||Math.floor((bus.total_seats||40)/2);}
          else{$a("currentBusLayout").value="Single decker";$a("currentBusSingleLayout").value=savedLayout;}
          $a("currentBusSingleCount").value=bus.total_seats||40;
          updateAdminBusLayouts();renderCurrentBusDocuments();syncCurrentBusCorrectionAccess();setAdminBusFormStep(1);setBusOnboardingView("form");$a("busOnboardingFormBack")?.focus();
        }
        function openBusOnboardingReview(bus) {
          if((bus.onboarding_status||"approved")==="needs_changes"){openAdminBusEdit(bus);return;}
          setBusOnboardingView("details");
          $a("busDetailsTitle").textContent=(bus.bus_name||"Bus")+" · Details";
          const content=$a("busDetailsContent");content.replaceChildren();
          let checklist;
          const state=bus.onboarding_status||"approved";
          const summary=document.createElement("div");summary.className="operator-onboarding-review-status";
          const top=document.createElement("div");top.className="operator-onboarding-review-status__top";
          const pill=document.createElement("strong");pill.textContent=state==="needs_changes"?"Objection Marked":state==="pending_review"?"Pending review":bus.active?"Approved · Active":"Approved · Inactive";pill.className=state==="approved"?"is-verified":state==="pending_review"?"is-pending":"";top.appendChild(pill);
          const changed=document.createElement("time");const changedAt=bus.reviewed_at||bus.submitted_at;if(changedAt)changed.textContent=(bus.reviewed_at?"Last reviewed ":"Submitted ")+new Date(changedAt).toLocaleString();top.appendChild(changed);summary.appendChild(top);
          let requested=[];let reviewerNote=String(bus.review_note||"");
          if(reviewerNote.startsWith("BT_REVIEW_V1:")){try{const parsed=JSON.parse(reviewerNote.slice(13));requested=Array.isArray(parsed.fields)?parsed.fields:[];reviewerNote=String(parsed.note||"");}catch{}}
          if(reviewerNote||requested.length){const remark=document.createElement("div"),label=document.createElement("strong"),note=document.createElement("span");remark.className="operator-review-remark";label.textContent=requested.length?"Requested corrections":"Admin remark";const labels={bus_name:"Bus name",bus_number:"RC registration number",bus_type:"Bus type",seat_layout:"Seat layout",total_seats:"Seat capacity",manufacturer:"Manufacturer",model:"Model",manufacture_year:"Manufacturing year",registered_owner_name:"Registered owner name",registration_certificate:"RC document",permit:"Vehicle permit",road_tax:"Road tax receipt",insurance:"Insurance certificate",fitness:"Fitness certificate",puc:"PUC document"};note.textContent=[requested.map((key)=>labels[key]||key).join(", "),reviewerNote].filter(Boolean).join(" · ");remark.append(label,note);summary.appendChild(remark);}content.appendChild(summary);
          const groups=[["Bus & seating",[["bus_name","Bus name",bus.bus_name],["bus_number","Registration number (RC)",bus.bus_number],["bus_type","Bus type",bus.bus_type],["seat_layout","Seat layout",bus.seat_layout],["total_seats","Total seats",bus.total_seats]]],["Additional details",[["manufacturer","Manufacturer",bus.manufacturer],["model","Model",bus.model],["manufacture_year","Manufacturing year",bus.manufacture_year],["registered_owner_name","Registered owner",bus.registered_owner_name]]]];
          for(const [title,fields] of groups){const group=document.createElement("section");group.className="operator-onboarding-detail-group";const h=document.createElement("h4");h.textContent=title;group.appendChild(h);const grid=document.createElement("dl");grid.className="operator-onboarding-detail-grid";for(const [key,label,value] of fields){const item=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");item.className="operator-onboarding-detail-item";item.dataset.reviewKey=key;dt.textContent=label;const shown=value==null?"":String(value).trim();dd.textContent=shown||"Not provided";if(!shown)dd.classList.add("is-missing");item.append(dt,dd);grid.appendChild(item);}group.appendChild(grid);content.appendChild(group);}
          const docsGroup=document.createElement("section");docsGroup.className="operator-onboarding-detail-group";const docsHeading=document.createElement("h4");docsHeading.textContent="Supporting vehicle documents";docsGroup.appendChild(docsHeading);const docs=document.createElement("div");docs.className="operator-onboarding-detail-grid";
          const legacyDocumentFields={permit:{number:bus.permit_number,to:bus.permit_valid_until},road_tax:{to:bus.road_tax_valid_until},insurance:{number:bus.insurance_policy_number,to:bus.insurance_valid_until},fitness:{number:bus.fitness_certificate_number,to:bus.fitness_valid_until},puc:{number:bus.puc_certificate_number,to:bus.puc_valid_until}};
          for(const [type,label] of Object.entries(currentBusDocumentLabels)){const doc=(bus.app_bus_documents||[]).find((item)=>(item.doc_type||item.type)===type),docPath=onboardingDocumentPath(doc),legacy=legacyDocumentFields[type]||{},item=document.createElement("div");item.className="admin-bus-review-document";item.dataset.reviewKey=type;const title=document.createElement("strong");title.textContent=label;item.appendChild(title);if(docPath)item.appendChild(createDocumentPreviewCard({...doc,type,path:docPath},null,()=>checklist?.markReviewed(type)));const values=[["Document number",doc?.document_number||legacy.number], ["Valid from",doc?.valid_from], ["Valid to",doc?.valid_to||legacy.to], ["Upload",docPath||doc?.file_name?"Uploaded":null]];for(const [caption,value] of values){const line=document.createElement("p"),labelNode=document.createElement("strong"),valueNode=document.createElement("span");line.className="operator-onboarding-help";line.style.margin="0";labelNode.textContent=caption+": ";const shown=value==null?"":String(value).trim();valueNode.textContent=shown||"Not provided";if(!shown)valueNode.classList.add("is-missing");line.append(labelNode,valueNode);item.appendChild(line);}docs.appendChild(item);}docsGroup.appendChild(docs);content.appendChild(docsGroup);
          const actionBar=document.createElement("div");actionBar.className="operator-onboarding-actions";
          const canReview=["pending_review","needs_changes"].includes(state);
          if(canReview){
            const busReviewFields=[
              {key:"bus_name",label:"Bus name",value:bus.bus_name},{key:"bus_number",label:"RC registration number",value:bus.bus_number},{key:"bus_type",label:"Bus type",value:bus.bus_type},{key:"seat_layout",label:"Seat layout",value:bus.seat_layout},{key:"total_seats",label:"Seat capacity",value:bus.total_seats},
              {key:"manufacturer",label:"Manufacturer",value:bus.manufacturer},{key:"model",label:"Model",value:bus.model},{key:"manufacture_year",label:"Manufacturing year",value:bus.manufacture_year},{key:"registered_owner_name",label:"Registered owner name",value:bus.registered_owner_name}
            ];
            for(const [type,label] of Object.entries(currentBusDocumentLabels)){const doc=(bus.app_bus_documents||[]).find((item)=>(item.doc_type||item.type)===type),legacy=legacyDocumentFields[type]||{},docPath=onboardingDocumentPath(doc),value=[doc?.document_number||legacy.number,doc?.valid_from,doc?.valid_to||legacy.to,docPath||doc?.file_name?"Uploaded":null].filter(isReviewFieldFilled).join(" · ");busReviewFields.push({key:type,label,value,reviewRequired:Boolean(docPath)});}
            checklist=createInlineReviewChecklist(busReviewFields,content);
            const note=document.createElement("textarea");note.className="operator-review-note-input admin-review-objection-note";note.placeholder="Add a short objection note for the operator";note.maxLength=500;note.setAttribute("aria-label","Objection note");note.hidden=true;content.appendChild(note);
            const verify=makeFleetRowAction("verify","Verify bus");verify.disabled=true;
            verify.onclick=async()=>{if(!checklist.snapshot().allVerified)return;if(!confirm("Verify this bus? It will remain inactive until you turn on the Active toggle."))return;verify.disabled=true;try{await req("rpc/app_admin_review_bus_onboarding",{method:"POST",body:JSON.stringify({p_bus_id:bus.id,p_status:"approved",p_review_note:null})});closeBusOnboardingReview();msg("Bus verified. Turn on its Active toggle when it is ready for use.");await loadAll();}catch(error){msg("Could not verify bus: "+error.message,true);verify.disabled=false;}};
            const objection=makeFleetRowAction("objection","Objection");objection.disabled=true;
            objection.onclick=async()=>{const result=checklist.snapshot(),remark=note.value.trim();if(!result.complete||!result.changes.length||!remark)return;objection.disabled=true;try{await req("rpc/app_admin_review_bus_onboarding",{method:"POST",body:JSON.stringify({p_bus_id:bus.id,p_status:"needs_changes",p_review_note:"BT_REVIEW_V1:"+JSON.stringify({fields:result.changes,note:remark})})});closeBusOnboardingReview();msg("Bus correction request sent to the operator.");await loadAll();}catch(error){msg("Could not request bus changes: "+error.message,true);objection.disabled=false;}};
            const syncActions=(result)=>{note.hidden=result.changes.length===0;verify.disabled=!result.allVerified;objection.disabled=!(result.complete&&result.changes.length>0&&note.value.trim());};
            checklist.onChange(syncActions);note.addEventListener("input",()=>syncActions(checklist.snapshot()));
            actionBar.append(checklist.progress,verify,objection);content.appendChild(actionBar);
          }else{const edit=makeFleetRowAction("edit","Edit bus");edit.onclick=()=>openAdminBusEdit(bus);actionBar.appendChild(edit);content.appendChild(actionBar);}
        }
        const iconifyAdminAction = (button) => {
          window.BusTripAdminTableTools?.iconifyButton(button);
          return button;
        };
        const makeFleetRowAction = (kind,label) => {
          const button=document.createElement("button");
          const styles={view:"is-view",edit:"is-edit",verify:"is-positive",objection:"is-warning"};
          const paths={
            view:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
            edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
            verify:'<path d="m5 12 4 4L19 6"/><circle cx="12" cy="12" r="10"/>',
            objection:'<path d="M12 3 2.8 19h18.4L12 3Z"/><path d="M12 9v4m0 3h.01"/>'
          };
          button.type="button";
          button.className="row-action admin-icon-action "+(styles[kind]||"is-view");
          button.title=label;
          button.setAttribute("aria-label",label);
          const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
          svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");
          svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");
          svg.setAttribute("stroke-width","2");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");
          svg.innerHTML=paths[kind]||paths.view;
          button.appendChild(svg);
          return button;
        };
        const makeFleetStatusToggle = (active,label,disabled=false,disabledTitle="") => {
          const toggle=document.createElement("button");toggle.type="button";toggle.className="fleet-status-toggle is-active-toggle "+(active?"is-active":"is-inactive");toggle.setAttribute("role","switch");toggle.setAttribute("aria-checked",String(Boolean(active)));toggle.setAttribute("aria-label",(active?"Deactivate ":"Activate ")+label);toggle.disabled=disabled;toggle.title=disabledTitle||(active?"Deactivate "+label:"Activate "+label);
          const track=document.createElement("span");track.className="fleet-status-toggle__track";track.setAttribute("aria-hidden","true");const thumb=document.createElement("span");thumb.className="fleet-status-toggle__thumb";thumb.setAttribute("aria-hidden","true");track.appendChild(thumb);toggle.appendChild(track);return toggle;
        };
        const setFleetStatusToggle = (toggle,active,label) => {
          toggle.classList.toggle("is-active",Boolean(active));toggle.classList.toggle("is-inactive",!active);toggle.setAttribute("aria-checked",String(Boolean(active)));toggle.setAttribute("aria-label",(active?"Deactivate ":"Activate ")+label);toggle.title=active?"Deactivate "+label:"Activate "+label;
        };
        const adminTableSearchTerms = new Map();
        const adminTablePageSizes = new Map();
        const adminTablePageIndexes = new Map();
        const adminTodayDate = () => {
          const parts = new Intl.DateTimeFormat("en-GB", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).formatToParts(new Date());
          const value = (type) => parts.find((part) => part.type === type)?.value || "";
          return value("year") + "-" + value("month") + "-" + value("day");
        };
        const adminDeleteErrorMessage = (error,tableName) => {
          const detail=String(error?.message||""),normalized=detail.toLowerCase();
          if(tableName==="app_trips"&&(normalized.includes("app_operator_settlements_order_id_fkey")||(normalized.includes("app_payment_orders")&&normalized.includes("app_operator_settlements"))))
            return "This trip can’t be permanently deleted because its payment is linked to an operator settlement. The trip and financial records are unchanged.";
          if(normalized.includes("foreign key constraint")||normalized.includes("violates foreign key"))
            return "This record can’t be permanently deleted because other records are linked to it. Resolve those linked records first, then try again.";
          return "Could not delete this record: "+(detail||"An unexpected error occurred.");
        };
        const list = (id, rows, render) => {
          const el = $a(id);
          if (!el) return;
          let pageSize = adminTablePageSizes.get(id) || 10;
          let pageIndex = adminTablePageIndexes.get(id) || 0;
          const priorSearch = el.querySelector(".admin-data-search");
          const restoreSearchFocus = priorSearch === document.activeElement;
          const restoreSelection = restoreSearchFocus
            ? [priorSearch.selectionStart, priorSearch.selectionEnd]
            : null;
          el.replaceChildren();
          if (!rows.length) {
            el.textContent = "No records yet.";
            return;
          }
          const wrap = document.createElement("div");
          wrap.className = "data-table-wrap";
          const table = document.createElement("table");
          table.className = "data-table";
          const thead = document.createElement("thead"),
            hr = document.createElement("tr");
          const isFare = id === "currentTripFares";
          const labels =
            id === "currentOperators"
              ? ["Operator", "Phone", "Email", "Status", "Review Status", "Actions"]
              : id === "currentConductors"
                ? ["Conductor", "Staff ID", "Email", "Phone", "Operator", "Bus", "Access", "Review status", "Actions"]
              : id === "currentBuses"
                ? ["Bus", "Registration number", "Type", "Operator", "Status", "Review status", "Actions"]
                : id === "currentRoutes"
                  ? ["Route", "Bus", "Fare Type", "Status", "Action"]
                  : id === "currentRouteStops"
                    ? [
                        "Route",
                        "Bus",
                        "Stop Order",
                        "Stop Name",
                        "Arrival",
                        "Departure",
                        "Action",
                      ]
                    : id === "currentTripsAdmin"
                      ? ["Journey Date", "Route", "Bus", "Status", "Action"]
                      : ["Boarding", "Dropping", "Fare", "Action"];
          labels.forEach((v) => {
            const th = document.createElement("th");
            th.textContent = v;
            hr.appendChild(th);
          });
          thead.appendChild(hr);
          table.appendChild(thead);
          const tbody = document.createElement("tbody");
          const orderedRows = ["currentBuses","currentConductors"].includes(id) ? [...rows].sort((a,b) => {
            const priority = (bus) => bus.onboarding_status === "pending_review" ? 0 : bus.onboarding_status === "needs_changes" ? 1 : 2;
            return priority(a)-priority(b) || String(a.submitted_at||"").localeCompare(String(b.submitted_at||"")) || String(a.bus_name||a.crew_name||"").localeCompare(String(b.bus_name||b.crew_name||""));
          }) : id === "currentTripsAdmin" ? [...rows].sort((a,b) => {
            const today = adminTodayDate();
            const aDate = String(a.journey_date || ""), bDate = String(b.journey_date || "");
            const aPast = aDate < today, bPast = bDate < today;
            if (aPast !== bPast) return aPast ? 1 : -1;
            const dateOrder = aPast ? bDate.localeCompare(aDate) : aDate.localeCompare(bDate);
            return dateOrder || String(a.id || "").localeCompare(String(b.id || ""));
          }) : rows;
          orderedRows.forEach((x) => {
            const tr = document.createElement("tr");
            const operatorOnboarding = Array.isArray(x.app_operator_onboarding) ? x.app_operator_onboarding[0] : x.app_operator_onboarding;
            const busNeedsReview = id === "currentBuses" && ["pending_review","needs_changes"].includes(x.onboarding_status);
            let cells = [];
            if (id === "currentOperators")
              cells = [
                x.operator_name,
                x.phone || "—",
                x.email || "—",
                ({pending_review:"Pending review",needs_changes:"Objection Marked",approved:x.active?"Approved · Active":"Approved · Inactive"}[x.onboarding_status] || (x.active?"Active":"Inactive")),
                operatorOnboarding ? [operatorOnboarding.status === "needs_changes" ? "Objection Marked" : operatorOnboarding.status?.replaceAll("_", " ") || "Pending review", ...(() => { const review = parseOperatorReviewNote(operatorOnboarding.review_note); return [review.fields.length ? "Fields: " + review.fields.map((key) => operatorReviewFields.find(([id]) => id === key)?.[1] || key).join(", ") : "", review.note ? "Note: " + review.note : ""]; })()].filter(Boolean).join(" · ") : "Not started",
              ];
            else if (id === "currentBuses")
              cells = [
                x.bus_name,
                x.bus_number || "—",
                x.bus_type || "—",
                operators.find((o) => o.id === x.operator_id)?.operator_name ||
                  "—",
                x.active ? "Active" : "Inactive",
                ({pending_review:"Pending review",needs_changes:"Objection Marked",approved:"Approved"}[x.onboarding_status] || "Approved"),
              ];
            else if (id === "currentConductors")
              cells = [
                x.crew_name,
                x.staff_code || "—",
                x.email || "—",
                x.phone || "—",
                x.operator_name || "—",
                x.bus_name ? x.bus_name + (x.bus_number ? " · " + x.bus_number : "") : "Unassigned",
                x.active ? "Active" : "Inactive",
                ({pending_review:"Pending review",needs_changes:"Objection Marked",approved:"Verified"}[x.onboarding_status] || "Verified"),
              ];
            else if (id === "currentRoutes")
              cells = [
                x.route_name,
                buses.find((b) => b.id === x.bus_id)?.bus_name || "—",
                x.fare_type || "—",
                x.active ? "Active" : "Inactive",
              ];
            else if (id === "currentRouteStops") {
              const r = routes.find((y) => y.id === x.route_id);
              cells = [
                r?.route_name || "—",
                buses.find((b) => b.id === r?.bus_id)?.bus_name || "—",
                x.stop_order,
                x.stop_name,
                x.arrival_time || "—",
                x.departure_time || "—",
              ];
            } else if (id === "currentTripsAdmin")
              cells = [
                x.journey_date,
                routes.find((r) => r.id === x.route_id)?.route_name || "—",
                buses.find((b) => b.id === x.bus_id)?.bus_name || "—",
                x.status || "—",
              ];
            else {
              const a = tripStops.find((z) => z.id === x.boarding_stop_id),
                b = tripStops.find((z) => z.id === x.dropping_stop_id);
              cells = [
                a?.stop_name || "—",
                b?.stop_name || "—",
                "₹" + Number(x.fare || 0).toLocaleString("en-IN"),
              ];
            }
            cells.forEach((v) => {
              const td = document.createElement("td");
              td.textContent = String(v);
              tr.appendChild(td);
            });
            const td = document.createElement("td");
            td.className = "action-cell";
            const fleetReviewPending = id === "currentOperators"
              ? ["pending_review","needs_changes"].includes(operatorOnboarding?.status)
              : ["currentBuses","currentConductors"].includes(id) && ["pending_review","needs_changes"].includes(x.onboarding_status);
            if (id === "currentOperators") {
              const view = makeFleetRowAction("view",fleetReviewPending?"Review operator":"View operator details");
              view.onclick = async () => {
                try {
                  const saved = await req("app_operator_onboarding?select=details,documents,status,review_note,updated_at,cashfree_vendor_id,cashfree_vendor_status,cashfree_vendor_synced_at,cashfree_vendor_error&operator_id=eq." + enc(x.id));
                  const record = Array.isArray(saved) ? saved[0] : null;
                  if (!record) { msg("No onboarding details have been saved for this operator yet.", true); return; }
                  if(record.status==="needs_changes"){edit.click();return;}
                  const content = $a("operatorOnboardingDetailsContent"), details = record.details || {};
                  let checklist;
                  $a("operatorDetailsScreenTitle").textContent = (x.operator_name || "Operator") + " · Onboarding details";
                  content.replaceChildren();
                  const reviewStatus = document.createElement("div"); reviewStatus.className = "operator-onboarding-review-status";
                  const statusTop = document.createElement("div"); statusTop.className = "operator-onboarding-review-status__top";
                  const status = document.createElement("strong");
                  const rawStatus = record.status || "pending_review";
                  status.textContent = rawStatus === "needs_changes" ? "Objection Marked" : rawStatus === "verified" ? "KYC verified" : "In review";
                  status.className = rawStatus === "verified" ? "is-verified" : rawStatus === "pending_review" ? "is-pending" : "";
                  statusTop.appendChild(status);
                  const updated = document.createElement("time"); updated.textContent = record.updated_at ? "Last updated " + new Date(record.updated_at).toLocaleString() : ""; statusTop.appendChild(updated);
                  reviewStatus.appendChild(statusTop);
                  const reviewNote = parseOperatorReviewNote(record.review_note);
                  if (reviewNote.note || reviewNote.fields.length) { const remark = document.createElement("div"), label = document.createElement("strong"), note = document.createElement("span"); remark.className = "operator-review-remark"; label.textContent = reviewNote.fields.length ? "Requested corrections" : "Admin remark"; note.textContent = [reviewNote.fields.map((key) => operatorReviewFields.find(([id]) => id === key)?.[1] || key).join(", "), reviewNote.note].filter(Boolean).join(" · "); remark.append(label, note); reviewStatus.appendChild(remark); }
                  content.appendChild(reviewStatus);
                  const settlementCard = document.createElement("section"); settlementCard.className = "operator-onboarding-notice";
                  const settlementStatus = record.cashfree_vendor_status ? `Cashfree vendor: ${record.cashfree_vendor_status}` : "Cashfree vendor is not registered";
                  const settlementText = document.createElement("span"); settlementText.textContent = `${settlementStatus} · Platform commission 7% · Operator share 93% · Default settlement T+1`;
                  settlementCard.appendChild(settlementText);
                  if (record.cashfree_vendor_id) { const vendorMeta = document.createElement("small"); vendorMeta.style.display = "block"; vendorMeta.style.marginTop = "4px"; vendorMeta.textContent = `Vendor ID ${record.cashfree_vendor_id}${record.cashfree_vendor_synced_at ? " · Checked " + new Date(record.cashfree_vendor_synced_at).toLocaleString() : ""}`; settlementCard.appendChild(vendorMeta); }
                  if (record.cashfree_vendor_error) { const vendorError = document.createElement("small"); vendorError.style.display = "block"; vendorError.style.marginTop = "4px"; vendorError.textContent = record.cashfree_vendor_error; settlementCard.appendChild(vendorError); }
                  content.appendChild(settlementCard);
                  const detailGroups = [
                    ["Company & bus service", [["operator_name", "Operator / display name", x.operator_name], ["legal_name", "Registered legal name"], ["business_phone", "Business contact phone", x.phone], ["operator_email", "Operator sign-in email", x.email], ["business_type", "Business constitution"], ["registration_id", "CIN / LLPIN / registration number"], ["registered_address", "Registered business address"], ["fleet_size", "Bus fleet size"], ["service_model", "Service model"], ["bus_service_types", "Bus types and services"], ["operating_regions", "Operating states & UTs"]]],
                    ["Owner, contacts, KYC & settlement", [["owner_name", "Owner / authorised person"], ["owner_phone", "Owner mobile"], ["owner_email", "Owner email"], ["operations_contact_name", "Day-to-day operating contact"], ["operations_contact_phone", "Operations contact phone"], ["operations_contact_email", "Operations contact email"], ["business_pan", "Business PAN"], ["owner_pan", "Owner / authorised person PAN"], ["gstin", "GSTIN"], ["account_holder", "Bank account holder"], ["account_number", "Bank account number"], ["ifsc", "IFSC"]]],
                  ];
                  detailGroups.forEach(([title, fields]) => {
                    const group = document.createElement("div"); group.className = "operator-onboarding-detail-group";
                    const heading = document.createElement("h4"); heading.textContent = title; group.appendChild(heading);
                    const grid = document.createElement("dl"); grid.className = "operator-onboarding-detail-grid";
                    fields.forEach(([key, label, fallback]) => {
                      const value = details[key] ?? fallback ?? "";
                      const box = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
                      box.className = "operator-onboarding-detail-item"; box.dataset.reviewKey = key; dt.textContent = label; dd.textContent = value === "" || value === null ? "Not provided" : String(value);
                      if (value === "" || value === null) dd.classList.add("is-missing");
                      box.append(dt, dd); grid.appendChild(box);
                    });
                    group.appendChild(grid); content.appendChild(group);
                  });
                  const docsHeading = document.createElement("h4"); docsHeading.textContent = "Verification documents"; docsHeading.className = "operator-onboarding-detail-group"; content.appendChild(docsHeading);
                  const docsGrid = document.createElement("div"); docsGrid.className = "document-preview-gallery";
                  for (const [key,label] of operatorReviewFields.filter(([key])=>key.startsWith("document:"))) {
                    const type=key.slice("document:".length),doc=operatorOnboardingDocument(record,type),item=document.createElement("div");item.className="admin-bus-review-document";item.dataset.reviewKey=key;
                    if(doc)item.appendChild(createDocumentPreviewCard({...doc,type,path:onboardingDocumentPath(doc)},null,()=>checklist?.markReviewed(key)));else{const title=document.createElement("strong");title.textContent=label;item.appendChild(title);}
                    const state=document.createElement("span");state.className="admin-bus-document-review-state "+(doc?(rawStatus==="verified"?"is-approved":"is-uploaded"):"is-missing");state.textContent=doc?(rawStatus==="verified"?"✓ Approved":"✓ Uploaded · awaiting verification"):"Not provided";item.appendChild(state);docsGrid.appendChild(item);
                  }
                  content.appendChild(docsGrid);
                  const reviewActions = document.createElement("div"); reviewActions.className = "operator-onboarding-actions";
                  if (rawStatus === "verified") {
              const cashfreeVendor = iconifyAdminAction(Object.assign(document.createElement("button"), { type: "button", className: "row-action is-view", textContent: record.cashfree_vendor_id ? "Refresh Cashfree verification" : "Register Cashfree settlement" }));
                    cashfreeVendor.onclick = async () => {
                      cashfreeVendor.disabled = true; cashfreeVendor.title = "Checking Cashfree…"; cashfreeVendor.setAttribute("aria-label", "Checking Cashfree…");
                      try {
                        const result = await adminBusRequest("/functions/v1/cashfree-register-operator", { method: "POST", body: JSON.stringify({ operator_id: x.id }) });
                        msg(`Cashfree vendor ${result.status || "registered"}. ${result.released_settlements || 0} held settlement(s) released to the payment queue.${result.more_held_settlements ? " Refresh the vendor again to release the remaining held settlements." : ""}`);
                        const latest = await req("app_operator_onboarding?select=cashfree_vendor_id,cashfree_vendor_status,cashfree_vendor_synced_at&operator_id=eq." + enc(x.id));
                        const latestRecord = Array.isArray(latest) ? latest[0] : null;
                        if (latestRecord) { settlementText.textContent = `Cashfree vendor: ${latestRecord.cashfree_vendor_status || "UNKNOWN"} · Platform commission 7% · Operator share 93% · Default settlement T+1`; cashfreeVendor.title = "Refresh Cashfree verification"; cashfreeVendor.setAttribute("aria-label", "Refresh Cashfree verification"); }
                      } catch (error) { msg("Cashfree vendor setup failed: " + error.message, true); cashfreeVendor.title = "Retry Cashfree setup"; cashfreeVendor.setAttribute("aria-label", "Retry Cashfree setup"); }
                      finally { cashfreeVendor.disabled = false; }
                    };
                    reviewActions.appendChild(cashfreeVendor);
                  }
                  const canReviewKyc = rawStatus === "pending_review" || rawStatus === "needs_changes";
                  if (canReviewKyc) {
                    const fallback={operator_name:x.operator_name,business_phone:x.phone,operator_email:x.email};
                    const operatorFields=operatorReviewFields.map(([key,label])=>{
                      if(key.startsWith("document:")){const type=key.slice("document:".length),doc=operatorOnboardingDocument(record,type);return {key,label,value:doc?(doc.file_name||"Uploaded document"):"",reviewRequired:Boolean(onboardingDocumentPath(doc))};}
                      return {key,label,value:details[key]??fallback[key]??""};
                    });
                    checklist=createInlineReviewChecklist(operatorFields,content);
                    const noteInput=document.createElement("textarea");noteInput.className="operator-review-note-input admin-review-objection-note";noteInput.placeholder="Add a short objection note for the operator";noteInput.maxLength=500;noteInput.setAttribute("aria-label","Objection note");noteInput.hidden=true;content.appendChild(noteInput);
                    const verifyProfile=makeFleetRowAction("verify","Verify operator KYC");verifyProfile.disabled=true;
                    verifyProfile.onclick=async()=>{
                      if(!checklist.snapshot().allVerified)return;
                      const requiredFields=["legal_name","business_type","owner_name","owner_phone","owner_email","business_pan","account_holder","account_number","ifsc","operating_regions","service_model","bus_service_types"],requiredDocs=["business_pan","bank_proof"];
                      const ownerMobile=String(details.owner_phone||"").replace(/\D/g,"").slice(-10);
                      if(requiredFields.some((key)=>!details[key])||requiredDocs.some((key)=>!operatorOnboardingDocument(record,key))){msg("Complete all required profile, bank and KYC document fields before marking verified.",true);return;}
                      if(!/^[6-9]\d{9}$/.test(ownerMobile)||!/^[A-Z]{5}\d{4}[A-Z]$/.test(String(details.business_pan).toUpperCase())||!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(details.ifsc).toUpperCase())||!/^\d{6,34}$/.test(String(details.account_number).replace(/\s/g,""))){msg("Verify the owner mobile, business PAN, account number and IFSC formats before approval.",true);return;}
                      if(details.owner_pan&&!/^[A-Z]{5}\d{4}[A-Z]$/.test(String(details.owner_pan).toUpperCase())){msg("Verify the authorised-person PAN format before approval.",true);return;}
                      if(details.gstin&&!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(String(details.gstin).toUpperCase())){msg("Verify the GSTIN format before approval.",true);return;}
                      const conditionalDocs=[[details.owner_pan,"owner_pan"],[details.registration_id,"registration"],[details.gstin,"gst_certificate"]];
                      if(conditionalDocs.some(([value,type])=>value&&!operatorOnboardingDocument(record,type))){msg("Upload the supporting document for each optional KYC identifier that was provided.",true);return;}
                      verifyProfile.disabled=true;try{await req("app_operator_onboarding?operator_id=eq."+enc(x.id),{method:"PATCH",body:JSON.stringify({status:"verified",review_note:null,updated_at:new Date().toISOString()})});msg("Operator KYC marked verified. You can activate the profile after Auth access is ready.");await loadAll();setOperatorOnboardingView("landing");}catch(error){msg("Could not update KYC status: "+error.message,true);verifyProfile.disabled=false;}
                    };
                    const objection=makeFleetRowAction("objection","Objection");objection.disabled=true;
                    objection.onclick=async()=>{const result=checklist.snapshot(),remark=noteInput.value.trim();if(!result.complete||!result.changes.length||!remark)return;objection.disabled=true;try{await req("app_operator_onboarding?operator_id=eq."+enc(x.id),{method:"PATCH",body:JSON.stringify({status:"needs_changes",review_note:"BT_REVIEW_V1:"+JSON.stringify({fields:result.changes,note:remark}),updated_at:new Date().toISOString()})});msg("Selected corrections and review remark sent to the operator.");await loadAll();setOperatorOnboardingView("landing");}catch(error){msg("Could not record the review: "+error.message,true);objection.disabled=false;}};
                    const syncActions=(result)=>{noteInput.hidden=result.changes.length===0;verifyProfile.disabled=!result.allVerified;objection.disabled=!(result.complete&&result.changes.length>0&&noteInput.value.trim());};
                    checklist.onChange(syncActions);noteInput.addEventListener("input",()=>syncActions(checklist.snapshot()));
                    reviewActions.append(checklist.progress,verifyProfile,objection);
                  } else { const editProfile = makeFleetRowAction("edit", "Edit operator profile"); editProfile.onclick = () => edit.click(); reviewActions.appendChild(editProfile); }
                  content.appendChild(reviewActions);
                  setOperatorOnboardingView("details");
                } catch (error) { msg("Could not load onboarding details: " + error.message, true); }
              };
              td.appendChild(view);
            }
            if (id === "currentBuses") {
              const review=makeFleetRowAction("view",fleetReviewPending?"Review bus":"View bus details");review.onclick=()=>openBusOnboardingReview(x);td.appendChild(review);
            }
            if (id === "currentConductors") { const view=makeFleetRowAction("view",fleetReviewPending?"Review conductor":"View conductor details");view.onclick=()=>openConductorReview(x);td.appendChild(view); }
            const isFleetEdit=["currentOperators","currentBuses","currentConductors"].includes(id);
            const edit = isFleetEdit ? makeFleetRowAction("edit",id==="currentOperators"?"Edit operator profile":id==="currentBuses"?"Edit bus details":"Edit conductor details") : document.createElement("button");
            edit.type = "button";
            if(!isFleetEdit){edit.className = "row-action";edit.classList.add(id === "currentTripsAdmin" ? "is-view" : "is-edit");edit.textContent = id === "currentTripsAdmin" ? "Details" : "Edit";}
            edit.onclick = async () => {
              if (id === "currentOperators") {
                let onboarding = null;
                try {
                  const saved = await req("app_operator_onboarding?select=details,documents,status,review_note&operator_id=eq." + enc(x.id));
                  onboarding = Array.isArray(saved) ? saved[0] : null;
                } catch (error) { msg("Could not load private onboarding details: " + error.message, true); return; }
                operatorOnboardingStatus = onboarding?.status || "pending_review";
                editingOperatorId = x.id;
                $a("currentOperatorName").value = x.operator_name || "";
                $a("currentOperatorPhone").value = x.phone || "";
                $a("currentOperatorEmail").value = x.email || "";
                const profile = onboarding?.details || {};
                operatorOnboardingOriginalProfile = { ...profile };
                operatorOnboardingOriginalOperator = { operator_name: x.operator_name || "", phone: x.phone || "", email: x.email || "" };
                const editReview = parseOperatorReviewNote(onboarding?.review_note);
                operatorCorrectionFields = onboarding?.status === "needs_changes" ? new Set(editReview.fields) : null;
                operatorCorrectionNote = onboarding?.status === "needs_changes" ? editReview.note : "";
                $a("currentOperatorForm").querySelectorAll("[data-onboarding-field]").forEach((field) => { field.value = profile[field.name] ?? (field.name === "cashfree_business_category" ? "Travel and Hospitality" : ""); });
                setOperatorRegions(profile.operating_regions || "");
                $a("operatorAccountNumberConfirm").value = profile.account_number || "";
                operatorOnboardingExistingDocs = onboarding?.documents || [];
                renderOperatorOnboardingDocumentStates();
                setOperatorOnboardingStep(1);
                setOperatorOnboardingView("form");
                $a("currentOperatorForm").scrollIntoView({
                  behavior: "smooth",
                });
              } else if (id === "currentBuses") {
                openAdminBusEdit(x);
              } else if (id === "currentConductors") {
                openConductorEdit(x);
              } else if (id === "currentRoutes") {
                editingRouteId = x.id;
                $a("currentRouteForm").querySelector(
                  "button[type=submit]",
                ).textContent = "Update Route";
                $a("currentRouteBus").value = x.bus_id || "";
                $a("currentRouteName").value = x.route_name || "";
                $a("currentFareType").value = x.fare_type || "manual";
                $a("currentRouteForm").scrollIntoView({ behavior: "smooth" });
              } else if (id === "currentRouteStops") {
                editingStopId = x.id;
                $a("currentStopForm").querySelector(
                  "button[type=submit]",
                ).textContent = "Update Stoppage";
                $a("currentStopRoute").value = x.route_id || "";
                $a("currentStopName").value = x.stop_name || "";
                $a("currentStopOrder").value = x.stop_order || 1;
                $a("currentStopArrival").value = x.arrival_time || "";
                $a("currentStopDeparture").value = x.departure_time || "";
                $a("currentStopForm").scrollIntoView({ behavior: "smooth" });
              } else if (id === "currentTripsAdmin") {
                alert(
                  "Trip details: " +
                    x.journey_date +
                    " | " +
                    (routes.find((r) => r.id === x.route_id)?.route_name ||
                      "") +
                    " | " +
                    x.status +
                    ". A database-safe trip update option will be added in a future update.",
                );
              } else {
                fill(
                  "currentFareTrip",
                  trips,
                  "id",
                  (z) =>
                    z.journey_date +
                    " | " +
                    (routes.find((r) => r.id === z.route_id)?.route_name ||
                      z.id),
                );
                $a("currentFareTrip").value =
                  x.trip_id || $a("currentFareTrip").value;
                loadFareSelectors().then(() => {
                  $a("currentFareBoarding").value = x.boarding_stop_id;
                  $a("currentFareDropping").value = x.dropping_stop_id;
                  $a("currentFareAmount").value = x.fare;
                  $a("currentTripFareForm").scrollIntoView({
                    behavior: "smooth",
                  });
                });
              }
            };
            if (isFleetEdit ? !fleetReviewPending : !busNeedsReview) td.appendChild(edit);
            if (id === "currentOperators" && !fleetReviewPending) {
              const subject=x.operator_name||"operator",toggle=makeFleetStatusToggle(Boolean(x.active),subject);
              toggle.onclick=async()=>{
                const nextActive=!Boolean(x.active);
                toggle.disabled=true;toggle.title=nextActive?"Checking operator verification…":"Saving status…";
                if(nextActive){try{const onboarding=await req("app_operator_onboarding?select=status&operator_id=eq."+enc(x.id));if(!Array.isArray(onboarding)||onboarding[0]?.status!=="verified"){setFleetStatusToggle(toggle,x.active,subject);toggle.disabled=false;msg("Review and mark the operator's KYC verified before activation.",true);return;}}catch(error){setFleetStatusToggle(toggle,x.active,subject);toggle.disabled=false;msg("Could not verify onboarding status: "+error.message,true);return;}}
                setFleetStatusToggle(toggle,nextActive,subject);toggle.disabled=true;toggle.title="Saving status…";toggle.setAttribute("aria-busy","true");
                try{await req("app_operators?id=eq."+enc(x.id),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({active:nextActive})});msg(nextActive?"Operator access activated. A matching Auth account is required for sign-in.":"Operator deactivated. Operator login is now disabled.");await loadAll();}
                catch(error){setFleetStatusToggle(toggle,x.active,subject);toggle.disabled=false;toggle.removeAttribute("aria-busy");msg("Could not change operator access: "+error.message,true);}
              };
              td.appendChild(toggle);
            }
            if (id === "currentBuses" && !fleetReviewPending) {
              const subject=x.bus_name||"bus",verified=x.onboarding_status==="approved",toggle=makeFleetStatusToggle(Boolean(x.active),subject,!verified&&!x.active,!verified&&!x.active?"Verify the bus before activation":"");
              toggle.onclick=async()=>{const nextActive=!Boolean(x.active);toggle.disabled=true;setFleetStatusToggle(toggle,nextActive,subject);toggle.disabled=true;toggle.title="Saving status…";toggle.setAttribute("aria-busy","true");try{await req("rpc/app_admin_set_bus_active",{method:"POST",body:JSON.stringify({p_bus_id:x.id,p_active:nextActive})});msg(nextActive?"Bus is active in the Operator App.":"Bus is inactive in the Operator App.");await loadAll();}catch(error){setFleetStatusToggle(toggle,x.active,subject);toggle.disabled=!verified&&!x.active;if(toggle.disabled)toggle.title="Verify the bus before activation";toggle.removeAttribute("aria-busy");msg("Could not change bus status: "+error.message,true);}};
              td.appendChild(toggle);
            }
            if (id === "currentConductors" && !fleetReviewPending) {
              const subject=x.crew_name||"conductor",verified=x.onboarding_status==="approved",toggle=makeFleetStatusToggle(Boolean(x.active),subject,!verified&&!x.active,!verified&&!x.active?"Verify the conductor before activation":"");
              toggle.onclick=async()=>{const nextActive=!Boolean(x.active);toggle.disabled=true;setFleetStatusToggle(toggle,nextActive,subject);toggle.disabled=true;toggle.title="Saving status…";toggle.setAttribute("aria-busy","true");try{await req("rpc/app_admin_set_conductor_active",{method:"POST",body:JSON.stringify({p_crew_id:x.id,p_active:nextActive})});msg(nextActive?"Conductor access is active in the Operator App.":"Conductor access is inactive in the Operator App.");await loadAll();}catch(error){setFleetStatusToggle(toggle,x.active,subject);toggle.disabled=!verified&&!x.active;if(toggle.disabled)toggle.title="Verify the conductor before activation";toggle.removeAttribute("aria-busy");msg("Could not change conductor status: "+error.message,true);}};
              td.appendChild(toggle);
            }
            if(!["currentOperators","currentBuses","currentConductors"].includes(id)){
              const tableName={currentRoutes:"app_routes",currentRouteStops:"app_route_stops",currentTripsAdmin:"app_trips",currentTripFares:"app_trip_fares"}[id];
              const del=document.createElement("button");del.type="button";del.className="row-action danger is-danger";del.textContent="Permanently delete";
              del.onclick=async()=>{if(!confirm("Permanently delete this record and all linked records, including related trips, bookings or tickets where applicable? This cannot be undone."))return;if(prompt('Type DELETE to permanently remove this record and its linked records.')!=="DELETE")return;del.disabled=true;try{await req("rpc/app_admin_permanently_delete",{method:"POST",body:JSON.stringify({p_table_name:tableName,p_row_id:x.id})});msg("Record and its linked records were permanently deleted.");await loadAll();}catch(error){msg(adminDeleteErrorMessage(error,tableName),true);del.disabled=false;}};
              td.appendChild(del);
            }
            tr.appendChild(td);
            tr.dataset.adminSearch = [...tr.querySelectorAll(":scope > td:not(.action-cell)")]
              .map((cell) => cell.textContent || "")
              .join(" ")
              .toLocaleLowerCase();
            if (id === "currentTripsAdmin") tr.dataset.tripDate = String(x.journey_date || "");
            tbody.appendChild(tr);
          });
          const searchableTables = ["currentOperators", "currentConductors", "currentBuses", "currentRoutes", "currentRouteStops", "currentTripsAdmin", "currentTripFares"];
          let searchInput = null;
          let searchInfo = null;
          let searchToolbar = null;
          let pageSizeSelect = null;
          let paginationInfo = null;
          let previousPage = null;
          let nextPage = null;
          let ensureRowsForPage = null;
          let searchLoadInProgress = false;
          let loadAllRowsForSearch = null;
          if (searchableTables.includes(id)) {
            searchToolbar = document.createElement("div");
            searchToolbar.className = "admin-data-search-toolbar";
            searchInput = document.createElement("input");
            searchInput.type = "search";
            searchInput.className = "admin-data-search";
            searchInput.placeholder = ({
              currentOperators: "Search operator, email or phone",
              currentConductors: "Search conductor, staff ID, email, phone or bus",
              currentBuses: "Search bus, registration or operator",
              currentRoutes: "Search route, bus or fare type",
              currentRouteStops: "Search route, stop or time",
              currentTripsAdmin: "Search route, bus, date or status",
              currentTripFares: "Search boarding, dropping or fare",
            })[id];
            searchInput.setAttribute("aria-label", searchInput.placeholder);
            searchInput.value = adminTableSearchTerms.get(id) || "";
            pageSizeSelect = document.createElement("select");
            pageSizeSelect.className = "admin-data-page-size";
            pageSizeSelect.setAttribute("aria-label", "Rows per page");
            [10, 25, 50, 100].forEach((size) => {
              const option = document.createElement("option");
              option.value = String(size);
              option.textContent = size + " rows";
              pageSizeSelect.appendChild(option);
            });
            pageSizeSelect.value = String(pageSize);
            searchInfo = document.createElement("small");
            searchInfo.className = "admin-data-search-info";
            const pageControlGroup = document.createElement("div");
            pageControlGroup.className = "admin-data-page-control-group";
            pageControlGroup.append(searchInfo, pageSizeSelect);
            searchToolbar.append(searchInput, pageControlGroup);
          }

          if (id === "currentTripsAdmin") {
            const tripRows = [...tbody.querySelectorAll("tr")];
            const today = adminTodayDate();
            const upcomingRows = tripRows.filter((row) => row.dataset.tripDate >= today);
            const pastRows = tripRows.filter((row) => row.dataset.tripDate < today);
            const appendTripSection = (title, sectionRows) => {
              const section = document.createElement("section");
              section.className = "admin-trip-table-section";
              section.dataset.tripLabel = title;
              const heading = document.createElement("h4");
              heading.className = "admin-trip-table-section__heading";
              heading.textContent = `${title} (${sectionRows.length})`;
              section.appendChild(heading);
              if (sectionRows.length) {
                const sectionTable = document.createElement("table");
                sectionTable.className = "data-table";
                sectionTable.appendChild(thead.cloneNode(true));
                const sectionBody = document.createElement("tbody");
                sectionRows.forEach((row) => sectionBody.appendChild(row));
                sectionTable.appendChild(sectionBody);
                section.appendChild(sectionTable);
              }
              const empty = document.createElement("p");
              empty.className = "admin-trip-table-empty muted";
              empty.hidden = sectionRows.length > 0;
              empty.textContent = `No ${title.toLowerCase()} found.`;
              section.appendChild(empty);
              wrap.appendChild(section);
            };
            appendTripSection("Upcoming trips", upcomingRows);
            appendTripSection("Past trips", pastRows);
          } else {
            table.appendChild(tbody);
            wrap.appendChild(table);
          }

          const applyTableSearch = () => {
            const query = searchInput ? searchInput.value.trim().toLocaleLowerCase() : "";
            const allRows = [...wrap.querySelectorAll("tbody tr[data-admin-search]")];
            const matches = allRows.filter((row) => !query || row.dataset.adminSearch.includes(query));
            const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
            pageIndex = Math.min(pageIndex, pageCount - 1);
            adminTablePageIndexes.set(id, pageIndex);
            const start = pageIndex * pageSize;
            const pageRows = new Set(matches.slice(start, start + pageSize));
            allRows.forEach((row) => { row.hidden = !pageRows.has(row); });
            if (id === "currentTripsAdmin") {
              wrap.querySelectorAll(".admin-trip-table-section").forEach((section) => {
                const sectionRows = [...section.querySelectorAll("tbody tr[data-admin-search]")];
                const visibleCount = sectionRows.filter((row) => !row.hidden).length;
                const totalCount = sectionRows.filter((row) => !query || row.dataset.adminSearch.includes(query)).length;
                const label = section.dataset.tripLabel || "Trips";
                const heading = section.querySelector(".admin-trip-table-section__heading");
                if (heading) heading.textContent = `${label} (${totalCount})`;
                const empty = section.querySelector(".admin-trip-table-empty");
                if (empty) {
                  empty.hidden = totalCount > 0;
                  empty.textContent = query ? `No ${label.toLowerCase()} match this search.` : `No ${label.toLowerCase()} found.`;
                }
                section.hidden = visibleCount === 0 && totalCount > 0;
              });
            }
            if (searchInfo) {
              searchInfo.textContent = matches.length
                ? `Showing ${start + 1}–${Math.min(start + pageSize, matches.length)} of ${matches.length} ${id === "currentTripsAdmin" ? "trip(s)" : "record(s)"}.`
                : query ? `No matching ${id === "currentTripsAdmin" ? "trips" : "records"}.` : "No records to show.";
            }
            if (paginationInfo) paginationInfo.textContent = hasMoreRows() && pageIndex + 1 >= pageCount
              ? `Page ${pageIndex + 1} · more rows`
              : `Page ${pageIndex + 1} of ${pageCount}`;
            if (previousPage) previousPage.disabled = pageIndex === 0;
            if (nextPage) nextPage.disabled = start + pageSize >= matches.length && !hasMoreRows();
          };
          if (searchInput) {
            searchInput.addEventListener("input", () => {
              const query = searchInput.value.trim().toLocaleLowerCase();
              adminTableSearchTerms.set(id, query);
              pageIndex = 0;
              adminTablePageIndexes.set(id, pageIndex);
              applyTableSearch();
              if (query && loadAllRowsForSearch && !searchLoadInProgress) {
                searchLoadInProgress = true;
                if (searchInfo) searchInfo.textContent = "Loading all records for search…";
                loadAllRowsForSearch()
                  .catch((error) => msg("Could not load all rows for search: " + error.message, true))
                  .finally(() => { searchLoadInProgress = false; });
              }
            });
            pageSizeSelect.addEventListener("change", async () => {
              pageSize = Number(pageSizeSelect.value) || 10;
              pageIndex = 0;
              adminTablePageSizes.set(id, pageSize);
              adminTablePageIndexes.set(id, pageIndex);
              try {
                if (ensureRowsForPage) await ensureRowsForPage(pageSize);
                else applyTableSearch();
              } catch (error) {
                msg("Could not load the selected table page: " + error.message, true);
              }
            });
          }
          applyTableSearch();
          if (searchToolbar) el.appendChild(searchToolbar);
          el.appendChild(wrap);
          if (searchInput && restoreSearchFocus) {
            searchInput.focus({ preventScroll: true });
            if (restoreSelection) searchInput.setSelectionRange(restoreSelection[0], restoreSelection[1]);
          }
          const queryFor = () => {
            const queries = {
              currentOperators: "app_operators?select=id,operator_name,phone,email,active,app_operator_onboarding(status,review_note)&order=operator_name",
              currentBuses: "app_buses?select=id,operator_id,bus_name,bus_number,bus_type,seat_layout,total_seats,manufacturer,model,manufacture_year,registered_owner_name,permit_number,permit_valid_until,road_tax_valid_until,insurance_policy_number,insurance_valid_until,fitness_certificate_number,fitness_valid_until,puc_certificate_number,puc_valid_until,app_bus_documents(id,bus_id,operator_id,doc_type,document_number,valid_from,valid_to,file_name,content_type,size,path,uploaded_at),active,onboarding_status,review_note,submitted_at,reviewed_at&order=onboarding_status.desc.nullslast,submitted_at.asc.nullslast,bus_name.asc",
              currentRoutes: "app_routes?select=id,bus_id,route_name,fare_type,active&order=route_name",
              currentRouteStops: "app_route_stops?select=id,route_id,shared_stop_id,stop_order,stop_name,arrival_time,departure_time,distance_km,segment_minutes&order=stop_order",
              currentTripsAdmin: "app_trips?select=id,route_id,bus_id,journey_date,status&order=journey_date.asc",
            };
            if (id === "currentTripFares") {
              const tripId = $a("currentFareTrip")?.value;
              return tripId
                ? "app_trip_fares?select=id,trip_id,boarding_stop_id,dropping_stop_id,fare&trip_id=eq." + enc(tripId)
                : "";
            }
            return queries[id] || "";
          };
          const setRows = (nextRows) => {
            if (id === "currentOperators") operators = nextRows;
            else if (id === "currentBuses") buses = nextRows;
            else if (id === "currentRoutes") routes = nextRows;
            else if (id === "currentRouteStops") routeStops = nextRows;
            else if (id === "currentTripsAdmin") trips = nextRows;
            else if (id === "currentTripFares") tripFares = nextRows;
          };
          const hasMoreRows = () => id === "currentTripsAdmin"
            ? !(upcomingTripsExhausted && pastTripsExhausted)
            : id !== "currentConductors" && rows.length >= 10 && !exhaustedAdminTablePages.has(id);
          const controls = document.createElement("div");
          controls.className = "admin-table-pagination";
          previousPage = document.createElement("button");
          previousPage.type = "button";
          previousPage.textContent = "Previous";
          paginationInfo = document.createElement("span");
          nextPage = document.createElement("button");
          nextPage.type = "button";
          nextPage.textContent = "Next";
          controls.append(previousPage, paginationInfo, nextPage);
            const loadPage = async (loadAll) => {
              if (id === "currentTripsAdmin") {
                const loadTripGroup = async (isPast) => {
                  let groupRows = isPast ? pastTrips : upcomingTrips;
                  let groupExhausted = isPast ? pastTripsExhausted : upcomingTripsExhausted;
                  if (groupExhausted) return;
                  let offset = groupRows.length;
                  const batchSize = loadAll ? 1000 : 10;
                  for (;;) {
                    const filter = isPast ? "lt" : "gte";
                    const order = isPast ? "desc" : "asc";
                    const path = "app_trips?select=id,route_id,bus_id,journey_date,status&journey_date=" + filter + "." + adminTodayDate() + "&order=journey_date." + order;
                    const nextRows = await req(path + "&limit=" + batchSize + "&offset=" + offset);
                    if (!Array.isArray(nextRows) || !nextRows.length) {
                      groupExhausted = true;
                      break;
                    }
                    groupRows.push(...nextRows);
                    trips.push(...nextRows);
                    offset += nextRows.length;
                    if (nextRows.length < batchSize) {
                      groupExhausted = true;
                      break;
                    }
                    if (!loadAll) break;
                  }
                  if (isPast) {
                    pastTrips = groupRows;
                    pastTripsExhausted = groupExhausted;
                  } else {
                    upcomingTrips = groupRows;
                    upcomingTripsExhausted = groupExhausted;
                  }
                };
                await Promise.all([
                  loadTripGroup(false),
                  loadTripGroup(true),
                ]);
                setRows(trips);
              } else {
                const path = queryFor();
                if (!path) return;
                for (let offset = rows.length; ; ) {
                  const batchSize = loadAll ? 1000 : 10;
                  let nextRows;
                  try { nextRows = await req(path + "&limit=" + batchSize + "&offset=" + offset); }
                  catch (error) {
                    if (id !== "currentBuses") throw error;
                    const fallbackPath = path.replace("document_number,valid_from,valid_to,", "");
                    nextRows = await req(fallbackPath + "&limit=" + batchSize + "&offset=" + offset);
                  }
                  if (!Array.isArray(nextRows) || !nextRows.length) {
                    exhaustedAdminTablePages.add(id);
                    break;
                  }
                  rows.push(...nextRows);
                  offset += nextRows.length;
                  if (nextRows.length < batchSize) {
                    exhaustedAdminTablePages.add(id);
                    break;
                  }
                  if (!loadAll) break;
                }
                setRows(rows);
              }
              if (id === "currentOperators") {
                fill("currentBusOperator", operators.filter((item) => item.active), "id", (item) => item.operator_name);
              } else if (id === "currentBuses") {
                fill("currentRouteBus", buses, "id", (item) => item.bus_name + " (" + (item.bus_number || "No number") + ")");
              } else if (id === "currentRoutes") {
                fill("currentStopRoute", routes, "id", (item) => item.route_name);
                fill("currentTripRoute", routes, "id", (item) => item.route_name);
              } else if (id === "currentTripsAdmin") {
                fill("currentFareTrip", trips, "id", (item) => item.journey_date + " | " + (routes.find((route) => route.id === item.route_id)?.route_name || item.id));
              }
              list(id, id === "currentTripsAdmin" ? trips : rows, render);
            };
            loadAllRowsForSearch = () => loadPage(true);
          ensureRowsForPage = async (neededRows) => {
            while (rows.length < neededRows && hasMoreRows()) await loadPage(false);
          };
          previousPage.onclick = () => {
            pageIndex = Math.max(0, pageIndex - 1);
            adminTablePageIndexes.set(id, pageIndex);
            applyTableSearch();
          };
          nextPage.onclick = async () => {
            pageIndex += 1;
            adminTablePageIndexes.set(id, pageIndex);
            try {
              await ensureRowsForPage((pageIndex + 1) * pageSize);
              applyTableSearch();
            } catch (error) {
              msg("Could not load the next table page: " + error.message, true);
            }
          };
          el.appendChild(controls);
          applyTableSearch();
        };
        let operators = [],
          buses = [],
          conductors = [],
          routes = [],
          routeStops = [],
          trips = [],
          upcomingTrips = [],
          pastTrips = [],
          tripStops = [],
          tripFares = [];
        let upcomingTripsExhausted = false;
        let pastTripsExhausted = false;
        let editingOperatorId = null,
          editingBusRecordId = null,
          editingConductorId = null,
          conductorEditStep = 1,
          editingRouteId = null,
          editingStopId = null;
        let currentBusSavedDocuments = [];
        let currentBusOnboardingStatus = "pending_review";
        let currentBusCorrectionFields = null;
        let currentBusCorrectionNote = "";
        let conductorCorrectionFields = null;
        let conductorCorrectionNote = "";
        let adminLoadPromise = null;
        async function loadAdminTrips() {
          const today = adminTodayDate();
          const tripFields = "app_trips?select=id,route_id,bus_id,journey_date,status";
          const [upcomingRows, pastRows] = await Promise.all([
            req(tripFields + "&journey_date=gte." + today + "&order=journey_date.asc&limit=10"),
            req(tripFields + "&journey_date=lt." + today + "&order=journey_date.desc&limit=10"),
          ]);
          upcomingTrips = Array.isArray(upcomingRows) ? upcomingRows : [];
          pastTrips = Array.isArray(pastRows) ? pastRows : [];
          upcomingTripsExhausted = upcomingTrips.length < 10;
          pastTripsExhausted = pastTrips.length < 10;
          trips = [...upcomingTrips, ...pastTrips];
          return trips;
        }
        function loadAll() {
          if (adminLoadPromise) return adminLoadPromise;
          adminLoadPromise = loadAllData().finally(() => {
            adminLoadPromise = null;
          });
          return adminLoadPromise;
        }
        async function loadAllData() {
          try {
            ["currentOperators", "currentBuses", "currentConductors", "currentRoutes", "currentRouteStops", "currentTripsAdmin", "currentTripFares"].forEach((id) => exhaustedAdminTablePages.delete(id));
            [operators, buses, conductors, routes, routeStops, trips] = await Promise.all([
              req(
                "app_operators?select=id,operator_name,phone,email,active,app_operator_onboarding(status,review_note)&order=operator_name&limit=10",
              ),
              (async () => {
                const busFields = "id,operator_id,bus_name,bus_number,bus_type,seat_layout,total_seats,manufacturer,model,manufacture_year,registered_owner_name,permit_number,permit_valid_until,road_tax_valid_until,insurance_policy_number,insurance_valid_until,fitness_certificate_number,fitness_valid_until,puc_certificate_number,puc_valid_until,active,onboarding_status,review_note,submitted_at,reviewed_at";
                const docsWithMetadata = "app_bus_documents(id,bus_id,operator_id,doc_type,document_number,valid_from,valid_to,file_name,content_type,size,path,uploaded_at)";
                const docsWithoutMetadata = "app_bus_documents(id,bus_id,operator_id,doc_type,file_name,content_type,size,path,uploaded_at)";
                const order = "&order=onboarding_status.desc.nullslast,submitted_at.asc.nullslast,bus_name.asc&limit=10";
                try { return await req("app_buses?select=" + busFields + "," + docsWithMetadata + order); }
                catch (error) {
                  console.warn("Bus document metadata is unavailable; loading the review queue without optional metadata.", error);
                  return await req("app_buses?select=" + busFields + "," + docsWithoutMetadata + order);
                }
              })(),
              req("rpc/app_admin_list_conductors", { method: "POST", body: "{}" }),
              req(
                "app_routes?select=id,bus_id,route_name,fare_type,active&order=route_name&limit=10",
              ),
              req(
                "app_route_stops?select=id,route_id,shared_stop_id,stop_order,stop_name,arrival_time,departure_time,distance_km,segment_minutes&order=stop_order&limit=10",
              ),
              loadAdminTrips(),
            ]);
            // UPDATE OVERVIEW STATISTICS
            const setOverviewStat = (id, value) => {
              const el = $a(id);
              if (el) el.textContent = String(value);
            };

            setOverviewStat("overviewOperators", operators.length);
            setOverviewStat("overviewBuses", buses.length);
            setOverviewStat("overviewRoutes", "—");
            setOverviewStat("overviewTrips", trips.length);
            const countTables = [
              ["overviewOperators", "app_operators"],
              ["overviewBuses", "app_buses"],
              ["overviewTrips", "app_trips"],
            ];
            const countResults = await Promise.allSettled(
              countTables.map(([, table]) =>
                req(table + "?select=id" + (table === "app_buses" ? "&active=eq.true" : ""), {
                  method: "HEAD",
                  includeHeaders: true,
                  headers: {
                    Prefer: "count=exact",
                    Range: "0-0",
                    "Range-Unit": "items",
                  },
                }),
              ),
            );
            countResults.forEach((result, index) => {
              if (result.status !== "fulfilled") return;
              const countText = result.value?.headers?.get("content-range")?.split("/").pop();
              const count = Number(countText);
              if (Number.isFinite(count)) setOverviewStat(countTables[index][0], count);
            });

            try {
              const catalog = await req("rpc/app_shared_route_catalog", { method: "POST", body: "{}" });
              const routePairs = (Array.isArray(catalog) ? catalog : []).filter((route) =>
                !route.return_route_id || String(route.route_id).localeCompare(String(route.return_route_id)) < 0,
              );
              setOverviewStat("overviewRoutes", routePairs.length);
            } catch (routeCountError) {
              console.warn("Could not load shared route count", routeCountError);
              setOverviewStat("overviewRoutes", "—");
            }

            try {
              const today = new Date().toLocaleDateString("en-CA", {
                timeZone: "Asia/Kolkata",
              });
              const tomorrow = new Date(
                new Date(today + "T00:00:00Z").getTime() + 86400000,
              ).toISOString().slice(0, 10);
              const todayStart = encodeURIComponent(today + "T00:00:00+05:30");
              const tomorrowStart = encodeURIComponent(tomorrow + "T00:00:00+05:30");
              const [bookingCountResult, todayRows] = await Promise.all([
                req("app_bookings?select=id", {
                  method: "HEAD",
                  includeHeaders: true,
                  headers: {
                    Prefer: "count=exact",
                    Range: "0-0",
                    "Range-Unit": "items",
                  },
                }),
                req(
                  "app_bookings?select=status,payment_status,fare,seats&created_at=gte." +
                    todayStart +
                    "&created_at=lt." +
                    tomorrowStart,
                ),
              ]);
              const countRange = bookingCountResult?.headers?.get("content-range") || "";
              const countText = countRange.split("/").pop();
              const totalBookingCount = countText && countText !== "*" ? Number(countText) : NaN;
              if (Number.isFinite(totalBookingCount)) adminBookingsTotalCount = totalBookingCount;
              setOverviewStat(
                "overviewBookings",
                Number.isFinite(totalBookingCount) ? totalBookingCount : "—",
              );

              const todayBookings = (Array.isArray(todayRows) ? todayRows : []).filter(
                (booking) => booking.status !== "cancelled",
              );

              setOverviewStat("overviewTodayBookings", todayBookings.length);

              const todayRevenue = todayBookings
                .filter(
                  (booking) =>
                    booking.status === "confirmed" &&
                    booking.payment_status === "paid",
                )
                .reduce((total, booking) => {
                  const seatCount = Array.isArray(booking.seats)
                    ? booking.seats.length
                    : 0;

                  return total + Number(booking.fare || 0) * seatCount;
                }, 0);

              setOverviewStat(
                "overviewTodayRevenue",
                "₹" + todayRevenue.toLocaleString("en-IN"),
              );
            } catch (error) {
              setOverviewStat("overviewBookings", "—");
              setOverviewStat("overviewTodayBookings", "—");
              setOverviewStat("overviewTodayRevenue", "—");
            }



// LOAD RECENT BOOKINGS - PROFESSIONAL SORTABLE TABLE
const recentContainer = $a("overviewRecentBookings");

if (recentContainer) {
  try {
    const recentBookingsQuery = "app_bookings?select=pnr,trip_id,customer_name,customer_phone,customer_email,boarding_name_snapshot,dropping_name_snapshot,seats,fare,status,payment_method,payment_status,passenger_details,created_at,cancelled_at&order=created_at.desc";
    const recentRows = await req(recentBookingsQuery + "&limit=10");
    let recentRowsExhausted = recentRows.length < 10;
    let recentPageSize = 10;
    let recentPageIndex = 0;

    recentContainer.replaceChildren();

    if (!recentRows.length) {
      recentContainer.textContent =
        "No bookings are available yet.";
    } else {
      const recentToolbar = document.createElement("div");
      recentToolbar.className = "admin-data-search-toolbar";
      const recentSearch = document.createElement("input");
      recentSearch.type = "search";
      recentSearch.className = "admin-data-search";
      recentSearch.placeholder = "Search PNR, customer, phone or route";
      recentSearch.setAttribute("aria-label", recentSearch.placeholder);
      const recentPageSizeSelect = document.createElement("select");
      recentPageSizeSelect.className = "admin-data-page-size";
      recentPageSizeSelect.setAttribute("aria-label", "Rows per page");
      [10, 25, 50, 100].forEach((size) => {
        const option = document.createElement("option");
        option.value = String(size);
        option.textContent = size + " rows";
        recentPageSizeSelect.appendChild(option);
      });
      const recentSearchInfo = document.createElement("small");
      recentSearchInfo.className = "admin-data-search-info";
      const recentPageControlGroup = document.createElement("div");
      recentPageControlGroup.className = "admin-data-page-control-group";
      recentPageControlGroup.append(recentSearchInfo, recentPageSizeSelect);
      recentToolbar.append(recentSearch, recentPageControlGroup);
      recentContainer.appendChild(recentToolbar);

      const tableWrap = document.createElement("div");
      tableWrap.className = "data-table-wrap";

      const table = document.createElement("table");
      table.className = "data-table";

      const columns = [
        { label: "Booking Date", key: "created_at" },
        { label: "PNR", key: "pnr" },
        { label: "Customer", key: "customer_name" },
        { label: "Route", key: "route" },
        { label: "Fare", key: "fare" },
        { label: "Status", key: "status" },
        { label: "Action", key: null },
      ];

      let sortKey = "created_at";
      let sortDirection = "desc";

      const thead = document.createElement("thead");
      const tbody = document.createElement("tbody");
      const headerRow = document.createElement("tr");
      const recentPagination = document.createElement("div");
      recentPagination.className = "admin-table-pagination";
      const recentPrevious = document.createElement("button");
      recentPrevious.type = "button";
      recentPrevious.textContent = "Previous";
      const recentPageInfo = document.createElement("span");
      const recentNext = document.createElement("button");
      recentNext.type = "button";
      recentNext.textContent = "Next";
      recentPagination.append(recentPrevious, recentPageInfo, recentNext);

      async function ensureRecentRows(requiredRows) {
        while (recentRows.length < requiredRows && !recentRowsExhausted) {
          const batchSize = Math.min(1000, Math.max(10, requiredRows - recentRows.length));
          const nextRows = await req(recentBookingsQuery + "&limit=" + batchSize + "&offset=" + recentRows.length);
          if (!Array.isArray(nextRows) || !nextRows.length) {
            recentRowsExhausted = true;
            break;
          }
          recentRows.push(...nextRows);
          if (nextRows.length < batchSize) recentRowsExhausted = true;
        }
      }

      function getSortValue(booking, key) {
        if (key === "route") {
          return (
            (booking.boarding_name_snapshot || "") +
            " " +
            (booking.dropping_name_snapshot || "")
          ).toLowerCase();
        }

        if (key === "created_at") {
          return new Date(booking.created_at || 0).getTime();
        }

        if (key === "fare") {
          return Number(booking.fare || 0);
        }

        return String(booking[key] || "").toLowerCase();
      }

      function renderRecentRows() {
        tbody.replaceChildren();

        const sortedRows = [...recentRows].sort((a, b) => {
          const first = getSortValue(a, sortKey);
          const second = getSortValue(b, sortKey);

          if (first < second) return sortDirection === "asc" ? -1 : 1;
          if (first > second) return sortDirection === "asc" ? 1 : -1;
          return 0;
        });

        const query = recentSearch.value.trim().toLowerCase();
        const matchingRows = sortedRows.filter((booking) => !query || [booking.pnr, booking.customer_name, booking.customer_phone, booking.boarding_name_snapshot, booking.dropping_name_snapshot, booking.status].some((value) => String(value || "").toLowerCase().includes(query)));
        const pageCount = Math.max(1, Math.ceil(matchingRows.length / recentPageSize));
        recentPageIndex = Math.min(recentPageIndex, pageCount - 1);
        const pageStart = recentPageIndex * recentPageSize;
        matchingRows.slice(pageStart, pageStart + recentPageSize).forEach((booking, index) => {
          const row = document.createElement("tr");
          row.className = index % 2 === 0 ? "table-row-even" : "table-row-odd";
          row.dataset.search = [booking.pnr, booking.customer_name, booking.customer_phone, booking.boarding_name_snapshot, booking.dropping_name_snapshot, booking.status].join(" ").toLowerCase();

          const values = [
            booking.created_at
              ? new Date(booking.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
              : "—",
            booking.pnr || "—",
            booking.customer_name || "—",
            (booking.boarding_name_snapshot || "?") +
              " → " +
              (booking.dropping_name_snapshot || "?"),
            "₹" + Number(booking.fare || 0).toLocaleString("en-IN"),
            booking.status || "—",
          ];

          values.forEach((value) => {
            const td = document.createElement("td");
            td.textContent = String(value);
            row.appendChild(td);
          });

          const actionCell = document.createElement("td");
          actionCell.className = "action-cell";

          const openBookings = document.createElement("button");
          openBookings.type = "button";
          openBookings.className = "row-action";
          openBookings.textContent = "View";

          openBookings.onclick = async () => {
            openBookings.disabled = true;
            openBookings.textContent = "Opening...";

            try {
              const found = await req("rpc/app_lookup_booking", {
                method: "POST",
                body: JSON.stringify({ p_pnr: booking.pnr }),
              });

              const ticket = Array.isArray(found) ? found[0] : found;

              if (!ticket?.booking_pnr) {
                throw new Error("Ticket details were not found for this PNR.");
              }

              const cachedRow = (latestAdminReportRows || []).find(
                (item) =>
                  String(item.pnr || "").toUpperCase() ===
                  String(booking.pnr || "").toUpperCase(),
              );

              const ticketBooking = adminBookingToTicket(
                cachedRow || booking,
                ticket,
              );

              openAdminTicket(ticketBooking, false);
            } catch (error) {
              alert("Could not open the ticket: " + error.message);
            } finally {
              openBookings.disabled = false;
              openBookings.textContent = "View";
            }
          };

          actionCell.appendChild(openBookings);
          row.appendChild(actionCell);
          tbody.appendChild(row);
        });
        recentSearchInfo.textContent = matchingRows.length
          ? `Showing ${pageStart + 1}–${Math.min(pageStart + recentPageSize, matchingRows.length)} of ${matchingRows.length}${recentRowsExhausted ? "" : " loaded"} booking(s).`
          : query ? "No bookings match this search." : "No bookings to show.";
        recentPageInfo.textContent = !recentRowsExhausted && recentPageIndex + 1 >= pageCount
          ? `Page ${recentPageIndex + 1} · more rows`
          : `Page ${recentPageIndex + 1} of ${pageCount}`;
        recentPrevious.disabled = recentPageIndex === 0;
        recentNext.disabled = pageStart + recentPageSize >= matchingRows.length && recentRowsExhausted;
      }

      columns.forEach((column) => {
        const th = document.createElement("th");

        if (column.key) {
          const sortButton = document.createElement("button");
          sortButton.type = "button";
          sortButton.dataset.sortLabel = column.label;
          sortButton.textContent = column.label;

          sortButton.style.cursor = "pointer";
          sortButton.style.border = "0";
          sortButton.style.background = "transparent";
          sortButton.style.font = "inherit";
          sortButton.style.fontWeight = "inherit";
          sortButton.style.color = "inherit";
          sortButton.style.padding = "0";
          sortButton.style.width = "100%";
          sortButton.style.textAlign = "inherit";

          sortButton.onclick = (event) => {
            event.stopPropagation();
            if (sortKey === column.key) {
              sortDirection = sortDirection === "asc" ? "desc" : "asc";
            } else {
              sortKey = column.key;
              sortDirection = column.key === "created_at" ? "desc" : "asc";
            }

            headerRow.querySelectorAll("button").forEach((button) => {
              button.textContent = button.dataset.sortLabel || button.textContent.replace(/[▲▼]/g, "").trim();
            });
            sortButton.textContent = column.label + (sortDirection === "asc" ? " ▲" : " ▼");

            renderRecentRows();
          };

          th.appendChild(sortButton);
        } else {
          th.textContent = column.label;
        }

        headerRow.appendChild(th);
      });

      thead.appendChild(headerRow);
      table.appendChild(thead);
      table.appendChild(tbody);

      tableWrap.appendChild(table);
      recentContainer.appendChild(tableWrap);
      recentContainer.appendChild(recentPagination);
      recentSearch.addEventListener("input", async () => {
        recentPageIndex = 0;
        renderRecentRows();
        if (recentSearch.value.trim() && !recentRowsExhausted) {
          recentSearchInfo.textContent = "Loading all bookings for search…";
          try {
            await ensureRecentRows(Number.MAX_SAFE_INTEGER);
            renderRecentRows();
          } catch (error) {
            recentSearchInfo.textContent = "Could not load all bookings for search: " + error.message;
          }
        }
      });
      recentPageSizeSelect.addEventListener("change", async () => {
        recentPageSize = Number(recentPageSizeSelect.value) || 10;
        recentPageIndex = 0;
        try {
          await ensureRecentRows(recentPageSize);
          renderRecentRows();
        } catch (error) {
          recentSearchInfo.textContent = "Could not load the selected table page: " + error.message;
        }
      });
      recentPrevious.addEventListener("click", () => {
        recentPageIndex = Math.max(0, recentPageIndex - 1);
        renderRecentRows();
      });
      recentNext.addEventListener("click", async () => {
        recentPageIndex += 1;
        try {
          await ensureRecentRows((recentPageIndex + 1) * recentPageSize);
          renderRecentRows();
        } catch (error) {
          recentSearchInfo.textContent = "Could not load the next table page: " + error.message;
        }
      });
      renderRecentRows();
    }
  } catch (error) {
    recentContainer.textContent =
      "Recent bookings load error: " + error.message;
  }
}








            fill("currentBusOperator", operators.filter((x) => x.active), "id", (x) => x.operator_name);
            fill(
              "currentRouteBus",
              buses,
              "id",
              (x) => x.bus_name + " (" + (x.bus_number || "No number") + ")",
            );
            fill(
              "currentStopRoute",
              routes,
              "id",
              (x) =>
                x.route_name +
                " | " +
                (buses.find((b) => b.id === x.bus_id)?.bus_name ||
                  "Bus not found") +
                " (" +
                (buses.find((b) => b.id === x.bus_id)?.bus_number ||
                  "No number") +
                ")",
            );
            fill(
              "currentTripRoute",
              routes,
              "id",
              (x) =>
                x.route_name +
                " | " +
                (buses.find((b) => b.id === x.bus_id)?.bus_name ||
                  "Bus not found") +
                " (" +
                (buses.find((b) => b.id === x.bus_id)?.bus_number ||
                  "No number") +
                ")",
            );
            fill(
              "currentFareTrip",
              trips,
              "id",
              (x) =>
                x.journey_date +
                " | " +
                (routes.find((r) => r.id === x.route_id)?.route_name || x.id),
            );
            list(
              "currentOperators",
              operators,
              (x) =>
                x.operator_name +
                " | " +
                (x.phone || "") +
                " | " +
                (x.active ? "Active" : "Inactive"),
            );
            list("currentConductors", Array.isArray(conductors) ? conductors : [], (x) =>
              x.crew_name + " | " + (x.email || "") + " | " + (x.operator_name || "") + " | " + (x.onboarding_status || "approved").replaceAll("_", " "),
            );
            list(
              "currentBuses",
              buses,
              (x) =>
                x.bus_name +
                " | " +
                (x.bus_number || "") +
                " | " +
                x.total_seats +
                " seats | " +
                (x.active ? "Active" : "Inactive"),
            );
            list(
              "currentRoutes",
              routes,
              (x) =>
                x.route_name +
                " | " +
                (buses.find((b) => b.id === x.bus_id)?.bus_name || "") +
                " | " +
                (x.active ? "Active" : "Inactive"),
            );
            list("currentRouteStops", routeStops, (x) => {
              const r = routes.find((y) => y.id === x.route_id);
              const b = r ? buses.find((y) => y.id === r.bus_id) : null;
              return (
                (r?.route_name || "Unknown route") +
                " | " +
                (b?.bus_name || "Unknown bus") +
                " (" +
                (b?.bus_number || "No number") +
                ") | Stop " +
                x.stop_order +
                ": " +
                x.stop_name +
                " | Arrival " +
                (x.arrival_time || "—") +
                " / Departure " +
                (x.departure_time || "—")
              );
            });
            list(
              "currentTripsAdmin",
              trips,
              (x) =>
                x.journey_date +
                " | " +
                (routes.find((r) => r.id === x.route_id)?.route_name || "") +
                " | " +
                x.status,
            );
            await loadFareSelectors();
            let sharedCatalogReady = true;
          try { await loadSharedCatalog(); }
          catch (sharedError) { sharedCatalogReady = false; msg("Routes setup migration is not applied yet: " + sharedError.message, true); }
            if (sharedCatalogReady) msg("current Admin data loaded.");
          } catch (e) {
            msg("current Admin data load error: " + e.message, true);
          }
        }
        async function loadFareSelectors() {
          const tripId = $a("currentFareTrip")?.value;
          if (!tripId) return;
          try {
            tripStops = await req(
              "app_trip_stops?select=id,stop_order,stop_name,arrival_time,departure_time&trip_id=eq." +
                enc(tripId) +
                "&order=stop_order",
            );
            fill(
              "currentFareBoarding",
              tripStops,
              "id",
              (x) => x.stop_order + ". " + x.stop_name,
            );
            fill(
              "currentFareDropping",
              tripStops,
              "id",
              (x) => x.stop_order + ". " + x.stop_name,
            );
            tripFares = await req(
              "app_trip_fares?select=id,trip_id,boarding_stop_id,dropping_stop_id,fare&trip_id=eq." +
                enc(tripId) + "&limit=10",
            );
            exhaustedAdminTablePages.delete("currentTripFares");
            list(
              "currentTripFares",
              tripFares,
              (x) =>
                (tripStops.find((s) => s.id === x.boarding_stop_id)
                  ?.stop_name || "?") +
                " → " +
                (tripStops.find((s) => s.id === x.dropping_stop_id)
                  ?.stop_name || "?") +
                " : ₹" +
                x.fare,
            );
          } catch (e) {
            msg("Fare selector error: " + e.message, true);
          }
        }
        const bind = (id, fn) => {
          const f = $a(id);
          if (f)
            f.addEventListener("submit", async (e) => {
              e.preventDefault();
              const b = f.querySelector("button[type=submit]");
              if (b) b.disabled = true;
              try {
                await fn();
                f.reset();
                if (id === "currentBusForm") closeBusOnboardingForm(false);
                else closeAdminEditor(id, false);
                await loadAll();
              } catch (err) {
                msg(err.message, true);
              } finally {
                if (b) b.disabled = false;
              }
            });
        };
        const adminEditors = new Map();
        const setupAdminEditor = (triggerId, formId, cancelId, onCancel) => {
          const trigger = $a(triggerId), form = $a(formId), cancel = $a(cancelId);
          if (!trigger || !form || !cancel) return;
          const section = form.closest(".admin-section-view");
          let focusedScreenSnapshot = null;
          const open = () => {
            form.hidden = false;
            if (section && !focusedScreenSnapshot) {
              const editorHeading = form.closest(".promo-admin-grid")?.previousElementSibling;
              const keep = (node) => node === form || form.contains(node) || node.contains(form) || (node.parentElement === section && node.matches("h3")) || node === editorHeading || editorHeading?.contains(node);
              const snapshot = [];
              section.querySelectorAll("*").forEach((node) => {
                if (keep(node)) return;
                snapshot.push([node, node.hidden]);
                node.hidden = true;
              });
              let ancestor = form.parentElement;
              while (ancestor && ancestor !== section) {
                ancestor.classList.add("admin-editor-ancestor");
                ancestor = ancestor.parentElement;
              }
              section.classList.add("admin-editor-screen");
              form.classList.add("admin-focused-form");
              focusedScreenSnapshot = snapshot;
            }
            trigger.hidden = true;
            form.scrollIntoView({ behavior: "smooth", block: "center" });
          };
          const close = (reset = true) => {
            if (reset) form.reset();
            form.hidden = true;
            if (focusedScreenSnapshot) {
              focusedScreenSnapshot.forEach(([node, wasHidden]) => { node.hidden = wasHidden; });
              focusedScreenSnapshot = null;
              section.classList.remove("admin-editor-screen");
              form.classList.remove("admin-focused-form");
              section.querySelectorAll(".admin-editor-ancestor").forEach((node) => node.classList.remove("admin-editor-ancestor"));
            }
            trigger.hidden = false;
            if (onCancel) onCancel();
          };
          adminEditors.set(formId, { open, close });
          trigger.addEventListener("click", open);
          cancel.addEventListener("click", () => close(true));
        };
        const openAdminEditor = (formId) => adminEditors.get(formId)?.open();
        const closeAdminEditor = (formId, reset = true) => adminEditors.get(formId)?.close(reset);
        setupAdminEditor("openSharedRouteForm", "sharedRouteForm", "sharedRouteCancelEdit", () => {
          editingSharedRouteId = "";
          $a("sharedRouteForm").querySelector('button[type="submit"]').textContent = "Add Route";
        });
        setupAdminEditor("openSharedStopForm", "sharedStopForm", "sharedStopCancelEdit", () => {
          editingSharedStopId = ""; clearSharedStopFields();
          $a("sharedStopSubmit").textContent = "Add Stop";
        });
        setupAdminEditor("openSharedFareForm", "sharedFareForm", "cancelSharedFareForm");
        setupAdminEditor("openCurrentTripForm", "currentTripForm", "cancelCurrentTripForm");
        setupAdminEditor("openAdminDeleteBookingForm", "adminDeleteBookingForm", "cancelAdminDeleteBookingForm");
        setupAdminEditor("openAdminHomePromoForm", "adminHomePromoForm", "cancelAdminHomePromoForm");
        setupAdminEditor("openAdminCampaignForm", "adminCampaignForm", "cancelAdminCampaignForm");
        let operatorOnboardingStep = 1;
        let operatorOnboardingExistingDocs = [];
        let operatorOnboardingStatus = "pending_review";
        let operatorCorrectionFields = null;
        let operatorCorrectionNote = "";
        let operatorOnboardingOriginalProfile = {};
        let operatorOnboardingOriginalOperator = {};
        function syncOperatorCorrectionAccess() {
          const form = $a("currentOperatorForm"); if (!form) return;
          const allowed = operatorCorrectionFields, isAllowed = (key) => allowed === null || allowed.has(key);
          form.querySelectorAll("[data-onboarding-field]").forEach((field) => { field.disabled = !isAllowed(field.name); });
          [["currentOperatorName", "operator_name"], ["currentOperatorPhone", "business_phone"], ["currentOperatorEmail", "operator_email"], ["operatorAccountNumberConfirm", "account_number"]].forEach(([id, key]) => { const field = $a(id); if (field) field.disabled = !isAllowed(key); });
          form.querySelectorAll("[data-operator-region]").forEach((field) => { field.disabled = !isAllowed("operating_regions"); });
          form.querySelectorAll("[data-operator-document]").forEach((field) => { field.disabled = !isAllowed("document:" + field.dataset.operatorDocument); });
          let banner = $a("operatorCorrectionNotice");
          if (allowed !== null) {
            if (!banner) { banner = document.createElement("div"); banner.id = "operatorCorrectionNotice"; banner.className = "operator-onboarding-review-status"; form.prepend(banner); }
            const names = [...allowed].map((key) => operatorReviewFields.find(([id]) => id === key)?.[1] || key);
            banner.textContent = ["Objection Marked",names.length ? "Update only: " + names.join(", ") : "No fields were selected for correction.",operatorCorrectionNote].filter(Boolean).join(" · ");
          } else banner?.remove();
        }
        function setOperatorOnboardingView(view) {
          const screens = { landing: "operatorOnboardingLanding", form: "operatorOnboardingFormScreen", details: "operatorOnboardingDetailsScreen" };
          Object.entries(screens).forEach(([name, id]) => { const panel = $a(id); if (panel) panel.hidden = name !== view; });
        }
        function resetOperatorOnboarding() {
          editingOperatorId = null;
          operatorOnboardingStatus = "pending_review";
          operatorCorrectionFields = null;
          operatorCorrectionNote = "";
          operatorOnboardingOriginalProfile = {};
          operatorOnboardingOriginalOperator = {};
          operatorOnboardingExistingDocs = [];
          $a("currentOperatorForm")?.reset();
          renderOperatorOnboardingDocumentStates();
          $a("operatorOnboardingDetailsContent")?.replaceChildren();
          syncOperatorCorrectionAccess();
          setOperatorOnboardingStep(1);
          setOperatorOnboardingView("landing");
        }
        $a("operatorOnboardingRegister")?.addEventListener("click", () => {
          editingOperatorId = null;
          operatorOnboardingStatus = "pending_review";
          operatorCorrectionFields = null; operatorCorrectionNote = ""; operatorOnboardingOriginalProfile = {}; operatorOnboardingOriginalOperator = {};
          operatorOnboardingExistingDocs = [];
          $a("currentOperatorForm")?.reset();
          renderOperatorOnboardingDocumentStates();
          syncOperatorCorrectionAccess();
          setOperatorOnboardingStep(1);
          setOperatorOnboardingView("form");
          $a("operatorOnboardingFormBack")?.focus();
        });
        $a("operatorOnboardingFormBack")?.addEventListener("click", resetOperatorOnboarding);
        $a("operatorOnboardingDetailsBack")?.addEventListener("click", resetOperatorOnboarding);
        setOperatorOnboardingView("landing");
        const onboardingDocumentLabels = { business_pan: "Business PAN", bank_proof: "Bank proof", owner_pan: "Owner PAN", registration: "Registration certificate", gst_certificate: "GST certificate" };
        const operatorReviewFields = [
          ["operator_name", "Operator / display name"], ["legal_name", "Registered legal name"], ["business_phone", "Business contact phone"], ["operator_email", "Operator sign-in email"],
          ["business_type", "Business constitution"], ["registration_id", "CIN / LLPIN / registration number"], ["registered_address", "Registered business address"], ["fleet_size", "Bus fleet size"],
          ["service_model", "Service model"], ["bus_service_types", "Bus types and services"], ["operating_regions", "Operating states & UTs"],
          ["owner_name", "Owner / authorised person name"], ["owner_phone", "Owner mobile"], ["owner_email", "Owner email"], ["operations_contact_name", "Day-to-day operating contact"], ["operations_contact_phone", "Operations contact phone"], ["operations_contact_email", "Operations contact email"],
          ["business_pan", "Business PAN"], ["owner_pan", "Owner / authorised person PAN"], ["gstin", "GSTIN"], ["account_holder", "Bank account holder"], ["account_number", "Bank account number"], ["ifsc", "IFSC"],
          ["document:business_pan", "Business PAN document"], ["document:bank_proof", "Bank proof document"], ["document:owner_pan", "Owner PAN document"], ["document:registration", "Registration certificate"], ["document:gst_certificate", "GST certificate"],
        ];
        function parseOperatorReviewNote(value) {
          const raw = String(value || "");
          if (raw.startsWith("BT_REVIEW_V1:")) { try { const parsed = JSON.parse(raw.slice(13)); return { note: String(parsed.note || ""), fields: Array.isArray(parsed.fields) ? parsed.fields.filter((key) => operatorReviewFields.some(([allowed]) => allowed === key)) : [] }; } catch {} }
          return { note: raw, fields: [] };
        }
        const operatorIndiaRegions = [
          { code: "AP", name: "Andhra Pradesh" }, { code: "AR", name: "Arunachal Pradesh" }, { code: "AS", name: "Assam" }, { code: "BR", name: "Bihar" },
          { code: "CG", name: "Chhattisgarh" }, { code: "GA", name: "Goa" }, { code: "GJ", name: "Gujarat" }, { code: "HR", name: "Haryana" },
          { code: "HP", name: "Himachal Pradesh" }, { code: "JH", name: "Jharkhand" }, { code: "KA", name: "Karnataka" }, { code: "KL", name: "Kerala" },
          { code: "MP", name: "Madhya Pradesh" }, { code: "MH", name: "Maharashtra" }, { code: "MN", name: "Manipur" }, { code: "ML", name: "Meghalaya" },
          { code: "MZ", name: "Mizoram" }, { code: "NL", name: "Nagaland" }, { code: "OD", name: "Odisha" }, { code: "PB", name: "Punjab" },
          { code: "RJ", name: "Rajasthan" }, { code: "SK", name: "Sikkim" }, { code: "TN", name: "Tamil Nadu" }, { code: "TS", name: "Telangana" },
          { code: "TR", name: "Tripura" }, { code: "UP", name: "Uttar Pradesh" }, { code: "UK", name: "Uttarakhand" }, { code: "WB", name: "West Bengal" },
          { code: "AN", name: "Andaman and Nicobar Islands" }, { code: "CH", name: "Chandigarh" }, { code: "DD", name: "Dadra and Nagar Haveli and Daman and Diu" }, { code: "DL", name: "Delhi (NCT)" },
          { code: "JK", name: "Jammu and Kashmir" }, { code: "LA", name: "Ladakh" }, { code: "LD", name: "Lakshadweep" }, { code: "PY", name: "Puducherry" },
        ];
        const operatorRegionsBox = $a("operatorServiceRegions");
        if (operatorRegionsBox) operatorRegionsBox.replaceChildren(...operatorIndiaRegions.map((region) => {
          const label = document.createElement("label"), input = document.createElement("input"), name = document.createElement("span");
          label.className = "operator-state-option"; input.type = "checkbox"; input.value = region.code; input.dataset.operatorRegion = "true";
          input.setAttribute("aria-label", region.name + " (" + region.code + ")");
          name.textContent = region.name + " (" + region.code + ")"; label.append(input, name); return label;
        }));
        function selectedOperatorRegions() { return [...(operatorRegionsBox?.querySelectorAll("input[data-operator-region]:checked") || [])].map((input) => input.value); }
        function setOperatorRegions(values) {
          const selected = new Set(String(values || "").split(/[,;|]/).map((value) => value.trim().toLowerCase()).filter(Boolean));
          operatorRegionsBox?.querySelectorAll("input[data-operator-region]").forEach((input) => {
            const region = operatorIndiaRegions.find((item) => item.code === input.value);
            input.checked = selected.has(region.code.toLowerCase()) || selected.has(region.name.toLowerCase());
          });
        }
        $a("operatorStatesSelectAll")?.addEventListener("click", () => operatorRegionsBox?.querySelectorAll("input[data-operator-region]").forEach((input) => { input.checked = true; }));
        $a("operatorStatesClearAll")?.addEventListener("click", () => operatorRegionsBox?.querySelectorAll("input[data-operator-region]").forEach((input) => { input.checked = false; }));
        let operatorEmailCheckToken = 0;
        function operatorLiveFeedback(field, state, message) {
          const host = field.closest(".operator-onboarding-grid > div") || field.parentElement;
          if (!host) return;
          let feedback = host.querySelector(`[data-operator-live-for="${field.id}"]`);
          if (!feedback) { feedback = document.createElement("small"); feedback.dataset.operatorLiveFor = field.id; feedback.className = "operator-live-check"; feedback.setAttribute("role", "status"); host.appendChild(feedback); }
          feedback.className = "operator-live-check is-" + state; feedback.textContent = message;
          field.classList.toggle("is-invalid-input", state === "invalid");
          if (state === "invalid") field.setAttribute("aria-invalid", "true"); else field.removeAttribute("aria-invalid");
        }
        function operatorPanFormat(value) { return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(String(value || "").trim().toUpperCase()); }
        function operatorPanCheckMessage(value) {
          const pan = String(value || "").trim().toUpperCase();
          if (!operatorPanFormat(pan)) return "Enter a valid 10-character PAN format.";
          const constitution = $a("operatorBusinessType")?.value;
          const expected = { Proprietorship: "P", Partnership: "F", "Limited Liability Partnership": "F", "Private Limited Company": "C", "Public Limited Company": "C" }[constitution];
          if (expected && pan[3] !== expected) return `PAN category does not match ${constitution}. Check both details.`;
          if (!constitution) return "PAN format looks valid; choose a constitution to cross-check its category.";
          return "PAN format and business constitution are consistent; identity is confirmed during KYC review.";
        }
        function operatorGstinCheckMessage() {
          const gstin = $a("operatorGstin").value.trim().toUpperCase(); if (!gstin) return "";
          if (!/^(0[1-9]|[1-2][0-9]|3[0-8]|97)[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) return "GSTIN structure or state code is invalid; check all 15 characters.";
          const pan = $a("operatorBusinessPan").value.trim().toUpperCase();
          if (!operatorPanFormat(pan)) return "GSTIN structure looks valid; enter the Business PAN to compare the embedded PAN.";
          if (operatorPanFormat(pan) && gstin.slice(2, 12) !== pan) return "GSTIN PAN does not match the Business PAN above.";
          return "GSTIN structure and PAN are consistent; registration is confirmed from the certificate during KYC review.";
        }
        function validateOperatorLiveField(field) {
          if (!field || field.disabled) return "";
          const value = String(field.value || "").trim(), id = field.id;
          if (!value && field.required) return "This field is required.";
          if (!value) return "";
          if (["currentOperatorName", "operatorLegalName", "operatorOwnerName", "operatorAccountHolder"].includes(id) && value.length < 2) return "Enter at least 2 characters.";
          if (["currentOperatorPhone", "operatorOwnerPhone", "operatorOpsContactPhone"].includes(id)) return /^[6-9]\d{9}$/.test(value.replace(/\D/g, "").slice(-10)) ? "Indian mobile format looks valid." : "Enter a valid 10-digit Indian mobile number.";
          if (["currentOperatorEmail", "operatorOwnerEmail", "operatorOpsContactEmail"].includes(id)) return field.checkValidity() ? "Email format looks valid." : "Enter a valid email address.";
          if (id === "operatorBusinessPan") return operatorPanCheckMessage(value);
          if (id === "operatorOwnerPan") return operatorPanFormat(value) && value.toUpperCase()[3] === "P" ? "Individual PAN format looks valid; document review is still required." : "Enter an individual PAN (4th character should be P).";
          if (id === "operatorBusinessType") return $a("operatorBusinessPan").value.trim() ? operatorPanCheckMessage($a("operatorBusinessPan").value) : "Business constitution selected.";
          if (id === "operatorGstin") return operatorGstinCheckMessage();
          if (id === "operatorAccountNumber" || id === "operatorAccountNumberConfirm") {
            const account = $a("operatorAccountNumber").value.trim(), confirm = $a("operatorAccountNumberConfirm").value.trim();
            if (!/^[0-9]{6,34}$/.test(account)) return "Use 6 to 34 digits for the bank account number.";
            if (id === "operatorAccountNumberConfirm" && account !== confirm) return "Account numbers do not match.";
            return id === "operatorAccountNumberConfirm" ? "Account numbers match; ownership is checked during Cashfree verification." : "Account number format looks valid; confirm it below.";
          }
          if (id === "operatorIfsc") return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(value.toUpperCase()) ? "IFSC format looks valid; bank ownership is checked during Cashfree verification." : "Enter an 11-character IFSC, for example SBIN0001234.";
          if (id === "operatorFleetSize") return Number.isInteger(Number(value)) && Number(value) > 0 && Number(value) <= 10000 ? "Fleet size looks valid." : "Enter a whole number from 1 to 10,000.";
          if (id === "operatorBusinessAddress" && value.length < 10) return "Enter a complete business address (at least 10 characters).";
          return "Looks good; information is still subject to document review.";
        }
        function refreshOperatorLiveChecks(field) {
          const inputs = field ? [field] : [...($a("currentOperatorForm")?.querySelectorAll("input:not([type=file]):not([type=checkbox]),select,textarea") || [])];
          for (const item of inputs) {
            const message = validateOperatorLiveField(item), host = item.closest(".operator-onboarding-grid > div") || item.parentElement;
            if (!message) { const feedback = host?.querySelector(`[data-operator-live-for="${item.id}"]`); if (feedback) feedback.textContent = ""; item.classList.remove("is-invalid-input"); item.removeAttribute("aria-invalid"); continue; }
            const invalid = /invalid|does not match|should be|enter a valid|enter an 11-character|whole number|at least|required\./i.test(message);
            const review = /confirmed during|checked during|subject to document review|choose a constitution/i.test(message);
            operatorLiveFeedback(item, invalid ? "invalid" : review ? "review" : "valid", message);
          }
          if (["operatorBusinessPan", "operatorGstin", "operatorBusinessType"].includes(field?.id)) {
            const pan = $a("operatorBusinessPan"), gstin = $a("operatorGstin");
            if (pan.value.trim()) { const message = operatorPanCheckMessage(pan.value); operatorLiveFeedback(pan, /invalid|does not match/i.test(message) ? "invalid" : /consistent|choose/i.test(message) ? "review" : "valid", message); }
            if (gstin.value.trim()) { const message = operatorGstinCheckMessage(); operatorLiveFeedback(gstin, /invalid|does not match/i.test(message) ? "invalid" : "review", message); }
          }
          if (["operatorAccountNumber", "operatorAccountNumberConfirm"].includes(field?.id)) {
            for (const id of ["operatorAccountNumber", "operatorAccountNumberConfirm"]) { const control = $a(id), message = validateOperatorLiveField(control); if (message) operatorLiveFeedback(control, /do not match|Use 6 to 34/i.test(message) ? "invalid" : "review", message); }
          }
        }
        async function checkOperatorEmailAvailability(field) {
          const email = field.value.trim().toLowerCase(); if (!email || !field.checkValidity() || field.disabled) return true;
          const token = ++operatorEmailCheckToken; operatorLiveFeedback(field, "pending", "Checking email availability…");
          try {
            const rows = await req("app_operators?select=id,email&email=ilike." + enc(email) + "&limit=10");
            if (token !== operatorEmailCheckToken || field.value.trim().toLowerCase() !== email) return true;
            const duplicate = (Array.isArray(rows) ? rows : []).some((row) => String(row.id) !== String(editingOperatorId || ""));
            operatorLiveFeedback(field, duplicate ? "invalid" : "valid", duplicate ? "This email is already assigned to an operator." : "No duplicate operator sign-in email found.");
            return !duplicate;
          } catch (_) { if (token === operatorEmailCheckToken) operatorLiveFeedback(field, "review", "Live availability could not be checked; the address may still be rejected if already registered."); return true; }
        }
        async function checkOperatorPhoneDuplicate(field) {
          const digits = field.value.replace(/\D/g, "").slice(-10); if (!/^[6-9]\d{9}$/.test(digits) || field.disabled) return;
          try {
            const rows = await req("app_operators?select=id,phone&phone=ilike.*" + enc(digits) + "&limit=20");
            const duplicate = (Array.isArray(rows) ? rows : []).some((row) => String(row.id) !== String(editingOperatorId || "") && String(row.phone || "").replace(/\D/g, "").slice(-10) === digits);
            if (duplicate) operatorLiveFeedback(field, "review", "This mobile matches an existing operator. Confirm that this shared business contact is intentional.");
          } catch (_) { /* Phone lookup is advisory; final KYC review remains authoritative. */ }
        }
        $a("currentOperatorForm")?.querySelectorAll("input:not([type=file]),select,textarea").forEach((field) => {
          field.addEventListener("input", () => { if (["operatorBusinessPan", "operatorOwnerPan", "operatorGstin", "operatorIfsc"].includes(field.id)) field.value = field.value.toUpperCase(); refreshOperatorLiveChecks(field); });
          field.addEventListener("change", () => refreshOperatorLiveChecks(field));
          field.addEventListener("blur", () => { refreshOperatorLiveChecks(field); if (field.id === "currentOperatorEmail") checkOperatorEmailAvailability(field); if (field.id === "currentOperatorPhone") checkOperatorPhoneDuplicate(field); });
        });
        operatorRegionsBox?.addEventListener("change", () => {
          let feedback = operatorRegionsBox.parentElement.querySelector(".operator-regions-live-check");
          if (!feedback) { feedback = document.createElement("small"); feedback.className = "operator-live-check operator-regions-live-check"; feedback.setAttribute("role", "status"); operatorRegionsBox.parentElement.appendChild(feedback); }
          feedback.className = "operator-live-check operator-regions-live-check " + (selectedOperatorRegions().length ? "is-valid" : "is-invalid");
          feedback.textContent = selectedOperatorRegions().length ? selectedOperatorRegions().length + " service area(s) selected; saved using state/UT short codes." : "Select at least one operating state or Union Territory.";
        });
        operatorOnboardingDocumentInputs().forEach((input) => input.addEventListener("change", () => {
          const file = input.files?.[0]; if (!file) return;
          if (file.size > 8 * 1024 * 1024) operatorLiveFeedback(input, "invalid", "Document exceeds the 8 MB limit.");
          else if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.type)) operatorLiveFeedback(input, "invalid", "Use a PDF, JPG, PNG or WEBP document.");
          else operatorLiveFeedback(input, "review", "File size and type look valid; a reviewer checks the document contents.");
        }));
        function onboardingProfile() {
          const profile = {};
          $a("currentOperatorForm")?.querySelectorAll("[data-onboarding-field]").forEach((field) => {
            profile[field.name] = field.value.trim();
          });
          profile.operating_regions = selectedOperatorRegions().join(", ");
          profile.business_phone = $a("currentOperatorPhone")?.value.trim() || "";
          profile.operator_email = $a("currentOperatorEmail")?.value.trim() || "";
          profile.established_year = profile.established_year ? Number(profile.established_year) : null;
          profile.fleet_size = profile.fleet_size ? Number(profile.fleet_size) : null;
          profile.business_pan = (profile.business_pan || "").toUpperCase();
          profile.owner_pan = (profile.owner_pan || "").toUpperCase();
          profile.gstin = (profile.gstin || "").toUpperCase();
          profile.ifsc = (profile.ifsc || "").toUpperCase();
          return profile;
        }
        const privateDocumentUrlCache = new Map();
        const documentThumbnailObjectUrls = new Set();
        function isPdfDocument(doc, file) {
          return (file?.type || doc?.content_type || "").toLowerCase() === "application/pdf" || /\.pdf($|[?#])/i.test(file?.name || doc?.file_name || doc?.path || "");
        }
        function getPrivateDocumentUrl(path) {
          const cached = privateDocumentUrlCache.get(path);
          if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.url);
          return adminBusRequest("/storage/v1/object/sign/operator-onboarding/" + path.split("/").map(encodeURIComponent).join("/"), { method:"POST", body:JSON.stringify({ expiresIn:3600 }) }).then((signed) => {
            const target = signed.signedURL || signed.signedUrl;
            if (!target) throw new Error("A signed document link was not returned.");
            const projectUrl = SUPABASE_URL.replace(/\/$/, "");
            const signedPath = String(target);
            const pathWithoutLeadingSlash = signedPath.replace(/^\/+/, "");
            const storagePath = pathWithoutLeadingSlash.startsWith("storage/v1/")
              ? "/" + pathWithoutLeadingSlash
              : "/storage/v1/" + pathWithoutLeadingSlash;
            const url = /^https?:\/\//i.test(signedPath) ? signedPath : projectUrl + storagePath;
            privateDocumentUrlCache.set(path, { url, expiresAt:Date.now() + 55 * 60 * 1000 });
            return url;
          });
        }
        function clearDocumentPreviewCards(container) {
          if (!container) return;
          container.querySelectorAll("img[data-preview-object-url]").forEach((image) => {
            const url = image.dataset.previewObjectUrl;
            if (url) { URL.revokeObjectURL(url); documentThumbnailObjectUrls.delete(url); }
          });
          container.replaceChildren();
        }
        function showUploadedImagePreview(src, title) {
          const dialog = $a("uploadedDocumentPreview"), image = $a("uploadedDocumentPreviewImage");
          if (!dialog || !image) return false;
          if (dialog.open) dialog.close();
          dialog.dataset.objectUrl = src.startsWith("blob:") ? src : "";
          $a("uploadedDocumentPreviewTitle").textContent = title;
          image.src = src; image.alt = title;
          dialog.showModal();
          return true;
        }
        function openUploadedDocument(doc, file = null, cachedUrl = "", onReviewed = () => {}) {
          const title = doc.label || onboardingDocumentLabels[doc.type] || currentBusDocumentLabels?.[doc.type] || "Uploaded document";
          const isPdf = isPdfDocument(doc, file);
          if (isPdf) {
            const popup = window.open("about:blank", "_blank");
            if (!popup) { msg("Allow pop-ups to open the PDF document in a new window.", true); return; }
            if (file) {
              const url = URL.createObjectURL(file); popup.location = url;
              onReviewed();
              window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
              return;
            }
            getPrivateDocumentUrl(doc.path).then((url) => { popup.location = url; onReviewed(); }).catch((error) => { popup.close(); msg("Could not open PDF: " + error.message, true); });
            return;
          }
          const show = (url) => { if(showUploadedImagePreview(url,title))onReviewed(); };
          if (file) { show(URL.createObjectURL(file)); return; }
          const urlPromise = cachedUrl ? Promise.resolve(cachedUrl) : getPrivateDocumentUrl(doc.path);
          urlPromise.then((url) => show(url)).catch((error) => msg("Could not load image document: " + error.message, true));
        }
        function createDocumentPreviewCard(doc, file = null, onReviewed = () => {}) {
          const type = doc.type || doc.doc_type || "document";
          const title = doc.label || onboardingDocumentLabels[type] || currentBusDocumentLabels?.[type] || "Uploaded document";
          const fileName = file?.name || doc.file_name || title;
          const pdf = isPdfDocument(doc, file);
          const card = document.createElement("div"); card.className = "document-preview-card";
          const trigger = document.createElement("button"); trigger.type = "button"; trigger.className = "document-preview-trigger"; trigger.setAttribute("aria-label", `${pdf ? "Open PDF" : "Preview image"}: ${title}`);
          let image = null, cachedUrl = "";
          if (pdf) { const badge = document.createElement("span"); badge.className = "document-preview-pdf"; badge.textContent = "PDF · OPEN"; trigger.appendChild(badge); }
          else {
            image = document.createElement("img"); image.alt = ""; image.loading = "lazy";
            if (file) { const url = URL.createObjectURL(file); image.src = url; image.dataset.previewObjectUrl = url; documentThumbnailObjectUrls.add(url); }
            else if (doc.path) getPrivateDocumentUrl(doc.path).then((url) => { if (image.isConnected) { cachedUrl = url; image.src = url; } }).catch(() => { if (image.isConnected) image.alt = "Preview unavailable"; });
            trigger.appendChild(image);
          }
          trigger.addEventListener("click", () => openUploadedDocument({ ...doc, type, label:title, file_name:fileName }, file, cachedUrl, onReviewed));
          const copy = document.createElement("div"); copy.className = "document-preview-copy";
          const name = document.createElement("strong"); name.textContent = title;
          const meta = document.createElement("span"); meta.textContent = fileName;
          copy.append(name, meta); card.append(trigger, copy);
          return card;
        }
        $a("closeUploadedDocumentPreview")?.addEventListener("click", () => $a("uploadedDocumentPreview")?.close());
        $a("uploadedDocumentPreview")?.addEventListener("close", (event) => {
          const dialog = event.currentTarget, image = $a("uploadedDocumentPreviewImage"), objectUrl = dialog.dataset.objectUrl;
          image.removeAttribute("src"); dialog.dataset.objectUrl = "";
          if (objectUrl) URL.revokeObjectURL(objectUrl);
        });
        function renderOperatorOnboardingReview() {
          const out = $a("operatorOnboardingReview");
          if (!out) return;
          const profile = onboardingProfile();
          const account = profile.account_number || "";
          const rows = [
            ["Operator", profile.operator_name], ["Legal business", profile.legal_name], ["Business phone", profile.business_phone], ["Sign-in email", profile.operator_email], ["Business constitution", profile.business_type], ["Registration number", profile.registration_id], ["GSTIN", profile.gstin], ["Registered address", profile.registered_address], ["Fleet size", profile.fleet_size], ["Service", [profile.service_model, profile.bus_service_types].filter(Boolean).join(" · ")], ["Operating states & UTs", profile.operating_regions],
            ["Owner / authorised person", profile.owner_name], ["Owner phone and email", [profile.owner_phone, profile.owner_email].filter(Boolean).join(" · ")], ["Operating contact", [profile.operations_contact_name, profile.operations_contact_phone, profile.operations_contact_email].filter(Boolean).join(" · ")], ["Owner PAN", profile.owner_pan],
            ["Business PAN", profile.business_pan], ["Account holder", profile.account_holder], ["Account number", account ? "••••" + account.slice(-4) : "—"], ["IFSC", profile.ifsc],
          ];
          out.replaceChildren(...rows.map(([label, value]) => { const item = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = label; dd.textContent = String(value || "—"); item.append(dt, dd); return item; }));
          const docs = $a("operatorOnboardingReviewDocuments");
          clearDocumentPreviewCards(docs);
          for (const input of operatorOnboardingDocumentInputs()) {
            const file = input.files?.[0], existing = operatorOnboardingExistingDocs.find((doc) => doc.type === input.dataset.operatorDocument);
            if (file) docs.appendChild(createDocumentPreviewCard({ type:input.dataset.operatorDocument, label:onboardingDocumentLabels[input.dataset.operatorDocument], file_name:file.name, content_type:file.type }, file));
            else if (existing) docs.appendChild(createDocumentPreviewCard(existing));
          }
          if (!docs.children.length) { const empty = document.createElement("p"); empty.className = "document-preview-empty"; empty.textContent = "No documents selected."; docs.appendChild(empty); }
        }
        function operatorOnboardingDocumentInputs() { return [...($a("currentOperatorForm")?.querySelectorAll("[data-operator-document]") || [])]; }
        function renderOperatorOnboardingDocumentStates() {
          for (const input of operatorOnboardingDocumentInputs()) {
            const type=input.dataset.operatorDocument, file=input.files?.[0], existing=operatorOnboardingExistingDocs.find((doc)=>doc.type===type&&doc.path);
            const state=file?"uploaded":existing?operatorOnboardingStatus==="verified"?"approved":"uploaded":"empty";
            const icon=$a("currentOperatorForm")?.querySelector(`[data-operator-upload-state="${type}"]`), label=$a("currentOperatorForm")?.querySelector(`[data-operator-upload-label="${type}"]`);
            if(icon){icon.className="admin-bus-upload-state is-"+state;icon.textContent=state==="empty"?"＋":"✓";}
            if(label)label.textContent=state==="empty"?"Select to upload":state==="approved"?"Approved":file?"Selected · awaiting verification":"Uploaded · awaiting verification";
          }
        }
        operatorOnboardingDocumentInputs().forEach((input)=>input.addEventListener("change",renderOperatorOnboardingDocumentStates));
        renderOperatorOnboardingDocumentStates();
        function setOperatorOnboardingStep(step) {
          const form = $a("currentOperatorForm");
          if (!form) return;
          operatorOnboardingStep = Math.max(1, Math.min(5, step));
          form.querySelectorAll("[data-onboarding-step]").forEach((panel) => { panel.hidden = Number(panel.dataset.onboardingStep) !== operatorOnboardingStep; });
          form.querySelectorAll("[data-onboarding-indicator]").forEach((item) => { if (Number(item.dataset.onboardingIndicator) === operatorOnboardingStep) item.setAttribute("aria-current", "step"); else item.removeAttribute("aria-current"); });
          const next = $a("operatorOnboardingNext"), back = $a("operatorOnboardingBack"), submit = $a("operatorOnboardingSubmit");
          if (next) { next.hidden = operatorOnboardingStep === 5; next.textContent = ["", "Continue to owner", "Continue to KYC & bank", "Continue to KYC & documents", "Review details"][operatorOnboardingStep] || "Continue"; }
          if (back) back.hidden = operatorOnboardingStep === 1;
          if (submit) { submit.hidden = operatorOnboardingStep !== 5; submit.textContent = editingOperatorId ? "Save operator details" : "Save pending operator"; }
          syncOperatorCorrectionAccess();
          if (operatorOnboardingStep === 5) renderOperatorOnboardingReview();
        }
        function validateOperatorOnboardingStep() {
          const form = $a("currentOperatorForm"), panel = form?.querySelector(`[data-onboarding-step="${operatorOnboardingStep}"]`);
          if (!panel) return false;
          for (const field of panel.querySelectorAll("input[required],select[required],textarea[required]")) if (!field.disabled && !field.reportValidity()) return false;
          for (const field of panel.querySelectorAll("input:not([type=file]):not([type=checkbox]),select,textarea")) {
            const message = validateOperatorLiveField(field);
            if (/invalid|does not match|should be|enter a valid|enter an 11-character|whole number|at least|required\./i.test(message)) { operatorLiveFeedback(field, "invalid", message); field.focus(); return false; }
          }
          if (operatorOnboardingStep === 1 && (operatorCorrectionFields === null || operatorCorrectionFields.has("operating_regions")) && !selectedOperatorRegions().length) { msg("Select at least one operating state or Union Territory.", true); operatorRegionsBox?.scrollIntoView({ behavior: "smooth", block: "center" }); return false; }
          if (operatorOnboardingStep === 3) {
            const account = $a("operatorAccountNumber"), confirm = $a("operatorAccountNumberConfirm");
            if (!account.disabled && account.value.trim() !== confirm.value.trim()) { confirm.setCustomValidity("Account numbers do not match."); confirm.reportValidity(); confirm.setCustomValidity(""); return false; }
            if (!account.disabled && !/^[0-9]{6,34}$/.test(account.value.trim())) { account.setCustomValidity("Enter a bank account number using 6 to 34 digits."); account.reportValidity(); account.setCustomValidity(""); return false; }
            if (!$a("operatorBusinessPan").disabled && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test($a("operatorBusinessPan").value.trim().toUpperCase())) { msg("Enter a valid 10-character business PAN.", true); return false; }
            const ifsc = $a("operatorIfsc").value.trim().toUpperCase();
            if (!$a("operatorIfsc").disabled && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) { $a("operatorIfsc").setCustomValidity("Enter a valid 11-character IFSC."); $a("operatorIfsc").reportValidity(); $a("operatorIfsc").setCustomValidity(""); return false; }
          }
          if (operatorOnboardingStep === 4) {
            const ownerPan = $a("operatorOwnerPan").value.trim().toUpperCase();
            if (!$a("operatorOwnerPan").disabled && ownerPan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(ownerPan)) { msg("Enter a valid 10-character authorised-person PAN.", true); return false; }
            const gstin = $a("operatorGstin").value.trim().toUpperCase();
            if (!$a("operatorGstin").disabled && gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) { msg("Enter a valid 15-character GSTIN.", true); return false; }
            const fleet = $a("operatorFleetSize").value.trim();
            if (!$a("operatorFleetSize").disabled && fleet && (!Number.isInteger(Number(fleet)) || Number(fleet) < 1 || Number(fleet) > 10000)) { msg("Enter a valid fleet size between 1 and 10,000.", true); return false; }
            const conditionalDocuments = [[$a("operatorOwnerPan").value.trim(), "owner_pan", "Owner PAN"], [$a("operatorRegistrationId").value.trim(), "registration", "Business registration"], [$a("operatorGstin").value.trim(), "gst_certificate", "GST registration"]];
            if (operatorCorrectionFields === null && conditionalDocuments.some(([value, type]) => value && !operatorOnboardingExistingDocs.some((doc) => doc.type === type) && !operatorOnboardingDocumentInputs().find((input) => input.dataset.operatorDocument === type)?.files?.[0])) { const missing = conditionalDocuments.find(([value, type]) => value && !operatorOnboardingExistingDocs.some((doc) => doc.type === type) && !operatorOnboardingDocumentInputs().find((input) => input.dataset.operatorDocument === type)?.files?.[0]); msg((missing?.[2] || "KYC") + " details need the matching supporting document.", true); return false; }
            const opsEmail = $a("operatorOpsContactEmail"); if (!opsEmail.disabled && opsEmail.value.trim() && !opsEmail.checkValidity()) { opsEmail.reportValidity(); return false; }
            const opsPhone = $a("operatorOpsContactPhone"); if (!opsPhone.disabled && opsPhone.value.trim() && !/^[6-9]\d{9}$/.test(opsPhone.value.replace(/\D/g, "").slice(-10))) { opsPhone.setCustomValidity("Enter a valid Indian mobile number."); opsPhone.reportValidity(); opsPhone.setCustomValidity(""); return false; }
          }
          if (operatorOnboardingStep === 2 && !$a("operatorOwnerPhone").disabled && !/^[6-9]\d{9}$/.test($a("operatorOwnerPhone").value.replace(/\D/g, "").slice(-10))) { $a("operatorOwnerPhone").setCustomValidity("Enter a valid Indian mobile number."); $a("operatorOwnerPhone").reportValidity(); $a("operatorOwnerPhone").setCustomValidity(""); return false; }
          if (operatorOnboardingStep === 4) {
            for (const input of operatorOnboardingDocumentInputs()) {
              const selected = input.files?.[0], hasExisting = operatorOnboardingExistingDocs.some((doc) => doc.type === input.dataset.operatorDocument);
              if (!input.disabled && input.dataset.required === "true" && !selected && !hasExisting) { msg((onboardingDocumentLabels[input.dataset.operatorDocument] || "Required document") + " is required.", true); input.focus(); return false; }
              if (selected && selected.size > 8 * 1024 * 1024) { msg(selected.name + " exceeds the 8 MB file limit.", true); input.focus(); return false; }
              if (selected && !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(selected.type)) { msg("Upload a PDF, JPG, PNG or WEBP document.", true); input.focus(); return false; }
            }
          }
          return true;
        }
        async function advanceOperatorOnboarding() {
          if (!validateOperatorOnboardingStep()) return;
          if (operatorOnboardingStep === 1 && !(await checkOperatorEmailAvailability($a("currentOperatorEmail")))) { msg("Use a unique operator sign-in email before continuing.", true); $a("currentOperatorEmail").focus(); return; }
          setOperatorOnboardingStep(operatorOnboardingStep + 1);
        }
        async function uploadOperatorOnboardingDocument(operatorId, input) {
          const file = input.files?.[0];
          if (!file) return operatorOnboardingExistingDocs.find((doc) => doc.type === input.dataset.operatorDocument) || null;
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "document";
          const objectPath = `${operatorId}/${input.dataset.operatorDocument}/${Date.now()}_${safeName}`;
          await adminBusRequest(`/storage/v1/object/operator-onboarding/${objectPath.split("/").map(encodeURIComponent).join("/")}`, { method: "POST", headers: { "Content-Type": file.type, "x-upsert": "false" }, body: file });
          return { type: input.dataset.operatorDocument, label: onboardingDocumentLabels[input.dataset.operatorDocument], file_name: file.name, content_type: file.type, size: file.size, path: objectPath, uploaded_at: new Date().toISOString() };
        }
        $a("operatorOnboardingNext")?.addEventListener("click", advanceOperatorOnboarding);
        $a("operatorOnboardingBack")?.addEventListener("click", () => setOperatorOnboardingStep(operatorOnboardingStep - 1));
        operatorOnboardingDocumentInputs().forEach((input) => { input.dataset.required = ["business_pan", "bank_proof"].includes(input.dataset.operatorDocument) ? "true" : "false"; input.addEventListener("change", renderOperatorOnboardingReview); });
        setOperatorOnboardingStep(1);
        $a("currentOperatorForm")?.addEventListener("submit", async (event) => {
          event.preventDefault();
          if (operatorOnboardingStep < 5) { advanceOperatorOnboarding(); return; }
          if (!validateOperatorOnboardingStep()) return;
          if (operatorCorrectionFields !== null && !operatorCorrectionFields.size) { msg("No fields were selected for correction. Ask an admin to mark the fields that need updating.", true); return; }
          const submit = $a("operatorOnboardingSubmit");
          if (submit.disabled) return;
          submit.disabled = true;
          if (!(await checkOperatorEmailAvailability($a("currentOperatorEmail")))) { msg("Use a unique operator sign-in email before saving.", true); setOperatorOnboardingStep(1); submit.disabled = false; $a("currentOperatorEmail").focus(); return; }
          const wasNewOperator = !editingOperatorId;
          const currentPayload = { operator_name: $a("currentOperatorName").value.trim(), phone: $a("currentOperatorPhone").value.trim(), email: $a("currentOperatorEmail").value.trim() };
          if (wasNewOperator && !currentPayload.operator_name) { msg("Enter the operator/display name before saving.", true); $a("currentOperatorName").focus(); submit.disabled = false; return; }
          const payload = wasNewOperator ? { ...currentPayload } : {};
          if (!wasNewOperator) {
            if (operatorCorrectionFields === null || operatorCorrectionFields.has("operator_name")) payload.operator_name = currentPayload.operator_name;
            if (operatorCorrectionFields === null || operatorCorrectionFields.has("business_phone")) payload.phone = currentPayload.phone;
            if (operatorCorrectionFields === null || operatorCorrectionFields.has("operator_email")) payload.email = currentPayload.email;
          }
          if (wasNewOperator) payload.active = false;
          try {
            let operatorId = editingOperatorId;
            if (operatorId) {
              await req("app_operators?id=eq." + enc(operatorId), { method: "PATCH", body: JSON.stringify({ ...payload, active: false }) });
            } else {
              const inserted = await req("app_operators", { method: "POST", body: JSON.stringify(payload) });
              operatorId = Array.isArray(inserted) ? inserted[0]?.id : inserted?.id;
              if (!operatorId) throw new Error("Operator record was saved but its ID was not returned. Reload the list before retrying.");
              editingOperatorId = operatorId;
            }
            const newDocuments = [...operatorOnboardingExistingDocs];
            for (const input of operatorOnboardingDocumentInputs()) {
              if (operatorCorrectionFields !== null && !operatorCorrectionFields.has("document:" + input.dataset.operatorDocument)) continue;
              const uploaded = await uploadOperatorOnboardingDocument(operatorId, input);
              if (uploaded) {
                const existingIndex = newDocuments.findIndex((doc) => doc.type === uploaded.type);
                if (existingIndex >= 0) newDocuments[existingIndex] = uploaded;
                else newDocuments.push(uploaded);
              }
              operatorOnboardingExistingDocs = [...newDocuments];
            }
            const editedProfile = onboardingProfile();
            const profile = wasNewOperator || operatorCorrectionFields === null ? editedProfile : { ...operatorOnboardingOriginalProfile };
            if (!wasNewOperator && operatorCorrectionFields !== null) {
              for (const key of operatorCorrectionFields) if (!key.startsWith("document:")) profile[key] = editedProfile[key];
            }
            delete profile.account_number_confirm;
            const savedDocs = newDocuments.filter(Boolean);
            operatorOnboardingExistingDocs = savedDocs;
            const onboarding = { operator_id: operatorId, details: profile, documents: savedDocs, status: "pending_review", review_note: null, submitted_by: null, updated_at: new Date().toISOString() };
            await req("app_operator_onboarding?on_conflict=operator_id", { method: "POST", headers: { Prefer: "return=representation,resolution=merge-duplicates" }, body: JSON.stringify(onboarding) });
            editingOperatorId = null;
            operatorCorrectionFields = null; operatorCorrectionNote = ""; operatorOnboardingOriginalProfile = {}; operatorOnboardingOriginalOperator = {};
            operatorOnboardingExistingDocs = [];
            $a("currentOperatorForm").reset();
            setOperatorOnboardingStep(1);
            setOperatorOnboardingView("landing");
            msg(wasNewOperator ? "Complete operator onboarding saved as inactive. Verify KYC and bank details before activation." : "Operator onboarding details updated.");
            await loadAll();
          } catch (error) {
            msg("Could not finish operator onboarding: " + error.message + ". The operator remains inactive; retry after correcting the issue.", true);
          } finally { submit.disabled = false; }
        });
        function updateAdminBusLayouts(){
          const dual=$a("currentBusLayout").value==="Double decker",singlePanel=$a("currentBusSingleDeckPanel"),doublePanel=$a("currentBusDeckLayouts");
          singlePanel.hidden=dual;doublePanel.hidden=!dual;
          $a("currentBusAcType").required=true;$a("currentBusLayout").required=true;
          const activeCounts=dual?[$a("currentBusLowerSeats"),$a("currentBusUpperBerths")]:[$a("currentBusSingleCount")];
          [$a("currentBusSingleCount"),$a("currentBusLowerSeats"),$a("currentBusUpperBerths")].forEach((field)=>{field.required=activeCounts.includes(field);});
          [$a("currentBusSingleSeatType"),$a("currentBusSingleLayout")].forEach((field)=>{field.required=!dual;});
          [$a("currentBusLowerSeatType"),$a("currentBusLowerLayout"),$a("currentBusUpperSeatType"),$a("currentBusUpperLayout")].forEach((field)=>{field.required=dual;});
          const count=(field)=>Math.max(0,Number.parseInt(field.value,10)||0),lower=count($a("currentBusLowerSeats")),upper=count($a("currentBusUpperBerths")),single=count($a("currentBusSingleCount"));
          const total=dual?lower+upper:single;$a("currentBusSeats").value=String(total);
          const lowerSleeper=$a("currentBusLowerSeatType").value==="Sleeper berths",upperSleeper=$a("currentBusUpperSeatType").value==="Sleeper berths",singleSleeper=$a("currentBusSingleSeatType").value==="Sleeper berths";
          const category=dual?(lowerSleeper===upperSleeper?(lowerSleeper?"Sleeper":"Seater"):"Seater + Sleeper"):(singleSleeper?"Sleeper":"Seater");
          $a("currentBusType").value=$a("currentBusAcType").value+" "+category;
          const details=dual?`Lower: ${$a("currentBusLowerSeatType").value} · ${$a("currentBusLowerLayout").value} · ${lower}  |  Upper: ${$a("currentBusUpperSeatType").value} · ${$a("currentBusUpperLayout").value} · ${upper}`:`${$a("currentBusSingleSeatType").value} · ${$a("currentBusSingleLayout").value} · ${single}`;
          $a("currentBusSeatSummary").textContent=`${$a("currentBusAcType").value} · ${dual?"Double decker":"Single decker"}\n${details}\nTotal: ${total}`;
        }
        const currentBusDocumentLabels = {
          registration_certificate: "Registration certificate (RC)", permit: "Vehicle permit", road_tax: "Road tax receipt / certificate",
          insurance: "Insurance certificate", fitness: "Fitness certificate", puc: "Pollution certificate (PUC)",
        };
        function renderCurrentBusDocuments() {
          const container = $a("currentBusDocuments");
          const form = $a("currentBusForm");
          if (!container || !form) return;
          clearDocumentPreviewCards(container);
          form.querySelectorAll("[data-bus-document]").forEach((input) => {
            const type = input.dataset.busDocument;
            const existing = currentBusSavedDocuments.find((doc) => doc.type === type);
            const name = form.querySelector(`[data-bus-file-name="${type}"]`);
            const file = input.files?.[0];
            const hasSavedFile = Boolean(existing?.path);
            const state = file ? "uploaded" : hasSavedFile ? currentBusOnboardingStatus === "approved" ? "approved" : "uploaded" : "empty";
            const stateIcon = form.querySelector(`[data-bus-upload-state="${type}"]`);
            const stateLabel = form.querySelector(`[data-bus-upload-label="${type}"]`);
            if (stateIcon) { stateIcon.className = "admin-bus-upload-state is-" + state; stateIcon.textContent = state === "empty" ? "＋" : "✓"; }
            if (stateLabel) stateLabel.textContent = state === "empty" ? "Select to upload" : state === "approved" ? "Approved" : file ? "Selected · awaiting approval" : "Uploaded · awaiting approval";
            if (name && !file) { name.textContent = hasSavedFile ? `On file: ${existing.file_name || currentBusDocumentLabels[type]}` : existing ? "Details saved · no file" : "Optional — no file selected"; name.style.color = ""; }
            const documentRecord = file ? { type, label:currentBusDocumentLabels[type], file_name:file.name, content_type:file.type, size:file.size } : existing;
            if (documentRecord?.path || file) container.appendChild(createDocumentPreviewCard(documentRecord, file));
            else if (documentRecord) { const metadata=document.createElement("small"); metadata.className="admin-bus-document-meta"; metadata.textContent=[documentRecord.document_number,documentRecord.valid_from&&`From ${documentRecord.valid_from}`,documentRecord.valid_to&&`To ${documentRecord.valid_to}`].filter(Boolean).join(" · "); if(metadata.textContent) container.appendChild(metadata); }
          });
        }
        function validateCurrentBusForm() {
          const registration = $a("currentBusNumber");
          registration.value = registration.value.toUpperCase().replace(/[\s-]/g, "");
          const standardPlate = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/.test(registration.value);
          const bharatPlate = /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(registration.value);
          if (!standardPlate && !bharatPlate) return "Enter a valid vehicle registration number (for example, MP18TB0001).";
          const total=Number($a("currentBusSeats").value);
          if(!Number.isInteger(total)||total<1||total>100)return "Enter a valid seat or berth count. Total capacity must be 1 to 100.";
          if($a("currentBusLayout").value==="Double decker"){
            const lower=Number($a("currentBusLowerSeats").value),upper=Number($a("currentBusUpperBerths").value);
            if(!Number.isInteger(lower)||!Number.isInteger(upper)||lower<1||upper<1||lower+upper!==total)return "Enter valid lower and upper deck counts. Total capacity must be 1 to 100.";
          }
          for (const input of $a("currentBusForm").querySelectorAll("[data-bus-document]")) {
            const file = input.files?.[0];
            if (!file) continue;
            if (file.size > 8 * 1024 * 1024) return `${file.name} exceeds the 8 MB file limit.`;
            const allowedTypes = ["application/pdf","image/jpeg","image/png","image/webp"];
            const allowedExtensions = /\.(pdf|jpe?g|png|webp)$/i.test(file.name);
            if ((file.type && !allowedTypes.includes(file.type)) || (!file.type && !allowedExtensions)) return "Use a PDF, JPG, PNG or WEBP vehicle document.";
          }
          return "";
        }
        async function uploadCurrentBusDocument(busId, operatorId, input) {
          const file = input.files?.[0];
          if (!file) return null;
          const type = input.dataset.busDocument;
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-100) || "document";
          const path = `${operatorId}/buses/${busId}/${type}/${Date.now()}_${safeName}`;
          await adminBusRequest("/storage/v1/object/operator-onboarding/" + path.split("/").map(encodeURIComponent).join("/"), { method:"POST", headers:{ "Content-Type":file.type || "application/octet-stream", "x-upsert":"false" }, body:file });
          return { type, label:currentBusDocumentLabels[type], file_name:file.name, content_type:file.type || "application/octet-stream", size:file.size, path, uploaded_at:new Date().toISOString() };
        }
        async function removeCurrentBusObjects(paths) {
          if (!paths.length) return;
          try { await adminBusRequest("/storage/v1/object/operator-onboarding", { method:"DELETE", body:JSON.stringify({ prefixes:paths }) }); } catch (error) { console.warn("Could not clean up replaced vehicle documents:", error); }
        }
        $a("currentBusNumber").addEventListener("input", (event) => { event.currentTarget.value = event.currentTarget.value.toUpperCase().replace(/[\s-]/g, ""); });
        $a("currentBusForm").querySelectorAll("[data-bus-document]").forEach((input) => input.addEventListener("change", () => {
          const label = $a("currentBusForm").querySelector(`[data-bus-file-name="${input.dataset.busDocument}"]`);
          const file = input.files?.[0];
          if (!file) { renderCurrentBusDocuments(); return; }
          const allowedTypes = ["application/pdf","image/jpeg","image/png","image/webp"];
          const allowedExtensions = /\.(pdf|jpe?g|png|webp)$/i.test(file.name);
          const error = file.size > 8 * 1024 * 1024 ? "File exceeds 8 MB." : ((file.type && !allowedTypes.includes(file.type)) || (!file.type && !allowedExtensions)) ? "Use PDF, JPG, PNG or WEBP." : "";
          if (label) { label.textContent = error ? `Invalid: ${error}` : `Selected: ${file.name}`; label.style.color = error ? "#b42332" : "#187344"; }
          renderCurrentBusDocuments();
        }));
        renderCurrentBusDocuments();
        [$a("currentBusAcType"),$a("currentBusLayout"),$a("currentBusSingleSeatType"),$a("currentBusLowerSeatType"),$a("currentBusUpperSeatType"),$a("currentBusSingleLayout"),$a("currentBusLowerLayout"),$a("currentBusUpperLayout")].forEach((input)=>input.addEventListener("change",updateAdminBusLayouts));
        [$a("currentBusSingleCount"),$a("currentBusLowerSeats"),$a("currentBusUpperBerths")].forEach((input)=>input.addEventListener("input",updateAdminBusLayouts)); updateAdminBusLayouts();setAdminBusFormStep(1);
        bind("currentBusForm", async () => {
          const validationError = validateCurrentBusForm();
          if (validationError) throw new Error(validationError);
          const payload = {
            operator_id: $a("currentBusOperator").value,
            bus_name: $a("currentBusName").value.trim(),
            bus_number: $a("currentBusNumber").value.trim(),
            bus_type: $a("currentBusType").value,
            total_seats: Number($a("currentBusSeats").value),
            manufacturer: $a("currentBusManufacturer").value.trim() || null,
            model: $a("currentBusModel").value.trim() || null,
            manufacture_year: $a("currentBusManufactureYear").value ? Number($a("currentBusManufactureYear").value) : null,
            registered_owner_name: $a("currentBusRegisteredOwner").value.trim() || null,
            seat_layout: $a("currentBusLayout").value === "Double decker"
              ? `double_deck:${$a("currentBusLowerLayout").value}:${$a("currentBusUpperLayout").value}:${$a("currentBusLowerSeats").value}:${$a("currentBusUpperBerths").value}`
              : `single_deck:${$a("currentBusSingleLayout").value}`,
          };
          let busId = editingBusRecordId;
          let createdBusId = null;
          const newlyUploadedPaths = [];
          const replacedPaths = [];
          if (!busId) {
            const inserted = await req("app_buses", { method:"POST", body:JSON.stringify({ ...payload, active:false, onboarding_status:"pending_review", review_note:null, submitted_at:new Date().toISOString(), reviewed_at:null }) });
            busId = Array.isArray(inserted) ? inserted[0]?.id : inserted?.id;
            if (!busId) throw new Error("Bus was added, but its ID was not returned. Reload the bus list before retrying.");
            createdBusId = busId;
          }
          const previousDocuments = [...currentBusSavedDocuments];
          const savedDocuments = [...currentBusSavedDocuments];
          const uploadedDocuments = [];
          try {
            for (const input of $a("currentBusForm").querySelectorAll("[data-bus-document]")) {
              const uploaded = await uploadCurrentBusDocument(busId, payload.operator_id, input);
              if (!uploaded) continue;
              newlyUploadedPaths.push(uploaded.path);
              uploadedDocuments.push(uploaded);
              const oldIndex = savedDocuments.findIndex((doc) => doc.type === uploaded.type);
              if (oldIndex >= 0) { if (savedDocuments[oldIndex].path) replacedPaths.push(savedDocuments[oldIndex].path); savedDocuments[oldIndex] = uploaded; }
              else savedDocuments.push(uploaded);
            }
            const documentRows = [...$a("currentBusForm").querySelectorAll("[data-bus-document-row]")].map((row) => {
              const type=row.dataset.busDocumentRow, file=row.querySelector(`[data-bus-document="${type}"]`).files?.[0];
              const uploaded=uploadedDocuments.find((doc)=>doc.type===type), existing=savedDocuments.find((doc)=>doc.type===type);
              const number=row.querySelector(`[data-bus-document-number="${type}"]`).value.trim();
              const from=row.querySelector(`[data-bus-valid-from="${type}"]`).value||null, to=row.querySelector(`[data-bus-valid-to="${type}"]`).value||null;
              if(!file&&!existing&&!number&&!from&&!to)return null;
              return {bus_id:busId,operator_id:payload.operator_id,doc_type:type,document_number:number||null,valid_from:from,valid_to:to,file_name:uploaded?.file_name??existing?.file_name??null,content_type:uploaded?.content_type??existing?.content_type??null,size:uploaded?.size??existing?.size??null,path:uploaded?.path??existing?.path??null,uploaded_at:uploaded?.uploaded_at??existing?.uploaded_at??new Date().toISOString()};
            }).filter(Boolean);
            for(const record of documentRows){const entry={...record,type:record.doc_type};const index=savedDocuments.findIndex((doc)=>doc.type===entry.type);if(index>=0)savedDocuments[index]=entry;else savedDocuments.push(entry);}
            if(documentRows.length) await req("app_bus_documents?on_conflict=bus_id,doc_type", {method:"POST",headers:{Prefer:"return=representation,resolution=merge-duplicates"},body:JSON.stringify(documentRows)});
            await req("app_buses?id=eq." + enc(busId), { method:"PATCH", body:JSON.stringify({ ...payload, active:false, onboarding_status:"pending_review", review_note:null, submitted_at:new Date().toISOString(), reviewed_at:null }) });
          } catch (error) {
            let metadataRestored = true;
            if (createdBusId) {
              try { await req("app_buses?id=eq." + enc(createdBusId), { method:"DELETE", headers:{ Prefer:"return=minimal" } }); }
              catch (cleanupError) { metadataRestored = false; console.warn("Could not remove incomplete bus registration:", cleanupError); }
            } else if (uploadedDocuments.length) {
              try {
                for (const uploaded of uploadedDocuments) {
                  const old = previousDocuments.find((doc) => doc.type === uploaded.type);
                  const filter = "bus_id=eq." + enc(busId) + "&doc_type=eq." + enc(uploaded.type);
                  if (old) {
                    await req("app_bus_documents?on_conflict=bus_id,doc_type", { method:"POST", headers:{ Prefer:"return=minimal,resolution=merge-duplicates" }, body:JSON.stringify([{ bus_id:busId, operator_id:old.operator_id || payload.operator_id, doc_type:uploaded.type, file_name:old.file_name, content_type:old.content_type, size:old.size, path:old.path, uploaded_at:old.uploaded_at }]) });
                  } else await req("app_bus_documents?" + filter, { method:"DELETE", headers:{ Prefer:"return=minimal" } });
                }
              } catch (cleanupError) { metadataRestored = false; console.warn("Could not roll back vehicle document metadata:", cleanupError); }
            }
            if (metadataRestored) await removeCurrentBusObjects(newlyUploadedPaths);
            throw error;
          }
          await removeCurrentBusObjects(replacedPaths);
          currentBusSavedDocuments = savedDocuments;
          editingBusRecordId = null;
          currentBusOnboardingStatus = "pending_review";
          currentBusCorrectionFields=null;currentBusCorrectionNote="";syncCurrentBusCorrectionAccess();
          $a("currentBusForm").querySelector(
            "button[type=submit]",
          ).textContent = "Add Bus";
          renderCurrentBusDocuments();
          await loadAll();
          setBusOnboardingView("landing");
          msg("Bus registration saved and sent for review with its vehicle documents.");
        });
        bind("currentRouteForm", async () => {
          const payload = {
            bus_id: $a("currentRouteBus").value,
            route_name: $a("currentRouteName").value.trim(),
            fare_type: $a("currentFareType").value,
          };
          await req(
            editingRouteId
              ? "app_routes?id=eq." + enc(editingRouteId)
              : "app_routes",
            {
              method: editingRouteId ? "PATCH" : "POST",
              body: JSON.stringify(payload),
            },
          );
          editingRouteId = null;
          $a("currentRouteForm").querySelector(
            "button[type=submit]",
          ).textContent = "Add Route";
          msg("Route saved.");
        });
        bind("currentStopForm", async () => {
          const payload = {
            route_id: $a("currentStopRoute").value,
            stop_name: $a("currentStopName").value.trim(),
            stop_order: Number($a("currentStopOrder").value),
            arrival_time: $a("currentStopArrival").value || null,
            departure_time: $a("currentStopDeparture").value || null,
          };
          await req(
            editingStopId
              ? "app_route_stops?id=eq." + enc(editingStopId)
              : "app_route_stops",
            {
              method: editingStopId ? "PATCH" : "POST",
              body: JSON.stringify(payload),
            },
          );
          editingStopId = null;
          $a("currentStopForm").querySelector(
            "button[type=submit]",
          ).textContent = "Add Stoppage";
          msg("Stoppage saved.");
        });
        const formatTripClock = (minute) => {
          const wrapped = ((minute % 1440) + 1440) % 1440;
          return String(Math.floor(wrapped / 60)).padStart(2, "0") + ":" + String(wrapped % 60).padStart(2, "0") + ":00";
        };
        const updateCurrentTripArrivalPreview = () => {
          const preview = $a("currentTripArrivalPreview");
          if (!preview) return;
          const routeId = $a("currentTripRoute")?.value;
          const stops = routeStops.filter((stop) => String(stop.route_id) === String(routeId)).sort((a, b) => Number(a.stop_order) - Number(b.stop_order));
          const totalMinutes = stops.slice(1).reduce((sum, stop) => sum + Math.max(0, Number(stop.segment_minutes) || 0), 0);
          const departure = $a("currentTripDeparture")?.value;
          if (stops.length < 2) { preview.textContent = "Select a route with at least two stops."; return; }
          if (totalMinutes <= 0) { preview.textContent = "Add travel times to this route's stop segments to calculate destination arrival."; return; }
          if (!departure) { preview.textContent = "Destination arrival will be calculated from this route's saved travel times."; return; }
          const [hour, minute] = departure.split(":").map(Number);
          const arrivalMinute = hour * 60 + minute + totalMinutes;
          const time = formatTripClock(arrivalMinute).slice(0, 5);
          const dayOffset = Math.floor(arrivalMinute / 1440);
          preview.textContent = "Estimated destination arrival: " + time + (dayOffset > 0 ? " (next day)" : "");
        };
        ["currentTripRoute", "currentTripDeparture"].forEach((id) => $a(id)?.addEventListener("input", updateCurrentTripArrivalPreview));
        ["currentTripRoute"].forEach((id) => $a(id)?.addEventListener("change", updateCurrentTripArrivalPreview));
        bind("currentTripForm", async () => {
          const routeId = $a("currentTripRoute").value;
          const route = routes.find((x) => x.id === routeId);
          if (!route) throw Error("Select a route.");
          const stops = routeStops
            .filter((x) => x.route_id === routeId)
            .sort((a, b) => a.stop_order - b.stop_order);
          if (stops.length < 2)
            throw Error(
              "Add at least two stops to the route before creating a trip.",
            );
          const date = $a("currentTripDate").value;
          const departure = $a("currentTripDeparture").value;
          if (!departure) throw Error("Set the bus departure time.");
          const toMinutes=(value)=>{const [h,m]=value.split(":").map(Number);return h*60+m;};
          const startMinute = toMinutes(departure);
          const totalSegmentMinutes = stops.slice(1).reduce((sum, stop) => sum + Math.max(0, Number(stop.segment_minutes) || 0), 0);
          if (totalSegmentMinutes <= 0) throw Error("Add travel times to the route's stop segments before scheduling this trip.");
          let elapsedMinutes = 0;
          const created = await req("app_trips", {
            method: "POST",
            body: JSON.stringify({
              route_id: routeId,
              bus_id: route.bus_id,
              journey_date: date,
              status: "scheduled",
            }),
          });
          const trip = created[0];
          try {
            await req("app_trip_stops", {
              method: "POST",
              body: JSON.stringify(
                stops.map((s,index) => {
                  if (index > 0) elapsedMinutes += Math.max(0, Number(s.segment_minutes) || 0);
                  const stopTime = index === 0 ? formatTripClock(startMinute) : formatTripClock(startMinute + elapsedMinutes);
                  return {
                  trip_id: trip.id,
                  original_stop_id: s.id,
                  stop_order: s.stop_order,
                  stop_name: s.stop_name,
                  arrival_time: stopTime,
                  departure_time: stopTime,
                  distance_km: Number(s.distance_km || 0),
                  segment_minutes: Number(s.segment_minutes || 0),
                };}),
              ),
            });
          } catch (e) {
            await req("app_trips?id=eq." + enc(trip.id), { method: "DELETE" });
            throw Error("Could not copy the trip stops: " + e.message);
          }
          await req("rpc/app_admin_apply_shared_route_fares", {
            method: "POST",
            body: JSON.stringify({ p_trip_id: trip.id }),
          });
          msg(
            "Trip created. Fares were copied from the route and bus category.",
          );
        });
        bind("currentTripFareForm", async () => {
          const tripId = $a("currentFareTrip").value,
            boarding = $a("currentFareBoarding").value,
            dropping = $a("currentFareDropping").value;
          const a = tripStops.find((x) => x.id === boarding),
            b = tripStops.find((x) => x.id === dropping);
          if (!a || !b || a.stop_order >= b.stop_order)
            throw Error("Choose boarding and drop-off stops in the correct order.");
          const amount = Number($a("currentFareAmount").value);
          const existing = tripFares.find(
            (x) =>
              x.boarding_stop_id === boarding &&
              x.dropping_stop_id === dropping,
          );
          if (existing)
            await req("app_trip_fares?id=eq." + enc(existing.id), {
              method: "PATCH",
              body: JSON.stringify({ fare: amount }),
            });
          else
            await req("app_trip_fares", {
              method: "POST",
              body: JSON.stringify({
                trip_id: tripId,
                boarding_stop_id: boarding,
                dropping_stop_id: dropping,
                fare: amount,
              }),
            });
          msg("Trip fare saved.");
        });
        if ($a("currentFareTrip"))
          $a("currentFareTrip").addEventListener("change", loadFareSelectors);
        const adminTab = $a("adminTab");
        if (adminTab)
          adminTab.addEventListener("click", () => {
            setTimeout(() => {
              if (!$a("adminPanel").hidden && getAdminAccessToken()) loadAll();
            }, 100);
          });
        window.addEventListener("apniBus:admin-booking-data-changed", () => {
          if (!$a("adminPanel").hidden && getAdminAccessToken()) loadAll();
        });

        const runAdminLoad = () => {
          setTimeout(() => {
            if (
              !$a("adminPanel").hidden &&
              getAdminAccessToken()
            ) {
              loadAll();
            }
          }, 300);
        });
        const originalRenderAdmin = window.renderAdmin;
        document.addEventListener("DOMContentLoaded", () => {});

        let moneyCenterData = null;
        const moneyCurrency = (value) => "₹" + Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const moneyStatusClass = (value) => ["settled", "success", "active"].includes(String(value).toLowerCase()) ? "is-good" : ["failed", "blocked", "not_linked"].includes(String(value).toLowerCase()) ? "is-bad" : "is-warn";
        const moneySettlementLabel = (value) => ({ awaiting_payment:"Awaiting split", waiting_window:"2-minute wait", ready:"Ready", processing:"Processing", submitted:"Split submitted", settled:"Settled", failed:"Failed", blocked:"Held for vendor setup", not_linked:"No settlement link" }[value] || value || "—");
        const moneyCycleLabel = (value) => ({ 1:"Cashfree default (1)", 8:"Instant schedule (8)", 9:"Instant schedule (9)" }[Number(value)] || "Not set");
        function moneyCenterMessage(text, state = "") { const node = $a("moneyCenterMessage"); if (!node) return; node.textContent = text; node.className = "money-center-message" + (state ? " is-" + state : ""); }
        async function moneyCenterCall(action, extra = {}) { return await adminBusRequest("/functions/v1/cashfree-admin-settlement", { method:"POST", body:JSON.stringify({ action, ...extra }) }); }
        function filteredMoneyPayments() {
          const from = $a("moneyDateFrom")?.value || "", to = $a("moneyDateTo")?.value || "", term = ($a("moneySearch")?.value || "").trim().toLowerCase();
          const paymentState = $a("moneyPaymentFilter")?.value || "all", splitState = $a("moneySettlementFilter")?.value || "all";
          return (moneyCenterData?.payments || []).filter((row) => {
            const date = String(row.created_at || "").slice(0,10), status = String(row.payment_status || "").toUpperCase();
            if (from && date < from || to && date > to) return false;
            if (paymentState !== "all" && status !== paymentState) return false;
            if (splitState !== "all" && row.settlement_status !== splitState) return false;
            if (term && ![row.order_id,row.pnr,row.operator_name].some((value) => String(value || "").toLowerCase().includes(term))) return false;
            return true;
          });
        }
        const moneyTablePageSizes = new Map();
        const moneyTablePageIndexes = new Map();
        function renderMoneyRows(target, rows) {
          if (!target) return;
          target.replaceChildren();
          const pageKey = target.id || "money-table";
          const pageSize = moneyTablePageSizes.get(pageKey) || 10;
          const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
          const pageIndex = Math.min(moneyTablePageIndexes.get(pageKey) || 0, pageCount - 1);
          moneyTablePageIndexes.set(pageKey, pageIndex);
          const start = pageIndex * pageSize;
          const pageRows = rows.slice(start, start + pageSize);
          const wrap = document.createElement("div"), table = document.createElement("table"), thead = document.createElement("thead"), head = document.createElement("tr"), body = document.createElement("tbody");
          wrap.className = "money-center-table-wrap"; table.className = "money-center-table";
          const controls = document.createElement("div"); controls.className = "admin-table-pagination money-table-pagination";
          const sizeLabel = document.createElement("label"); sizeLabel.className = "admin-table-pagination__size";
          const sizeSelect = document.createElement("select"); sizeSelect.className = "admin-data-page-size"; sizeSelect.setAttribute("aria-label", "Rows per page");
          [10, 25, 50, 100].forEach((size) => { const option = document.createElement("option"); option.value = String(size); option.textContent = String(size); sizeSelect.appendChild(option); });
          sizeSelect.value = String(pageSize); const rowCount = document.createElement("small"); rowCount.className = "admin-data-search-info"; rowCount.textContent = `Showing ${rows.length ? start + 1 : 0}–${Math.min(start + pageSize, rows.length)} of ${rows.length} row(s).`; sizeLabel.append(rowCount, sizeSelect);
          const previous = document.createElement("button"); previous.type = "button"; previous.textContent = "Previous"; previous.disabled = pageIndex === 0;
          const pageInfo = document.createElement("span"); pageInfo.textContent = `Page ${pageIndex + 1} of ${pageCount}`;
          const next = document.createElement("button"); next.type = "button"; next.textContent = "Next"; next.disabled = start + pageSize >= rows.length;
          controls.append(sizeLabel, previous, pageInfo, next); wrap.appendChild(controls);
          sizeSelect.addEventListener("change", () => { moneyTablePageSizes.set(pageKey, Number(sizeSelect.value) || 10); moneyTablePageIndexes.set(pageKey, 0); renderMoneyCenter(); });
          previous.addEventListener("click", () => { moneyTablePageIndexes.set(pageKey, Math.max(0, pageIndex - 1)); renderMoneyCenter(); });
          next.addEventListener("click", () => { moneyTablePageIndexes.set(pageKey, pageIndex + 1); renderMoneyCenter(); });
          ["Date", "Order / PNR", "Operator", "Payment", "Fare", "Platform fee", "Operator share", "Settlement", "Settlement ref / UTR", "Actions"].forEach((label) => { const th=document.createElement("th"); th.textContent=label; head.appendChild(th); });
          thead.appendChild(head); table.append(thead,body);
          const actionsFor = (row) => {
            const box=document.createElement("div"); box.className="money-row-actions";
            if (row.settlement_status !== "not_linked" && String(row.payment_status).toUpperCase() === "SUCCESS") {
              const reconcile=document.createElement("button"); reconcile.type="button"; reconcile.className="row-action is-view"; reconcile.textContent="Reconcile"; reconcile.onclick=async()=>{reconcile.disabled=true;try{const result=await moneyCenterCall("reconcile_order",{order_id:row.order_id});moneyCenterMessage(`Cashfree status refreshed for ${row.order_id}: ${moneySettlementLabel(result.status)}.`,"success");await loadMoneyCenter(false);}catch(error){moneyCenterMessage("Reconciliation failed: "+error.message,"error");reconcile.disabled=false;}}; box.appendChild(reconcile);
              if (["failed","blocked"].includes(row.settlement_status)) { const retry=document.createElement("button"); retry.type="button"; retry.className="row-action is-positive"; retry.textContent="Retry split"; retry.onclick=async()=>{retry.disabled=true;try{const result=await moneyCenterCall("retry_split",{order_id:row.order_id});moneyCenterMessage(`Settlement retry queued for ${row.order_id}; Cashfree split is attempted after the required wait.`,"success");await loadMoneyCenter(false);}catch(error){moneyCenterMessage("Retry failed: "+error.message,"error");retry.disabled=false;}}; box.appendChild(retry); }
            }
            return box;
          };
          pageRows.forEach((row)=>{
            const tr=document.createElement("tr"), date=new Date(row.created_at).toLocaleString();
            const settlementReference=[row.cashfree_settlement_id ? "ID "+row.cashfree_settlement_id : "",row.settlement_utr ? "UTR "+row.settlement_utr : ""].filter(Boolean).join(" · ") || "Pending reconciliation";
            const values=[date,`${row.order_id || "—"}${row.pnr ? " · PNR "+row.pnr : ""}`,row.operator_name || "Not linked",String(row.payment_status || "—").toUpperCase(),moneyCurrency(row.amount),moneyCurrency(row.platform_commission_amount),moneyCurrency(row.operator_amount),moneySettlementLabel(row.settlement_status),settlementReference];
            values.forEach((value,index)=>{const td=document.createElement("td");td.textContent=String(value);if(index===7){const pill=document.createElement("span");pill.className="money-status-pill "+moneyStatusClass(row.settlement_status);pill.textContent=String(value);td.replaceChildren(pill);if(row.settlement_error)td.title=String(row.settlement_error);}tr.appendChild(td);});
            const actionCell=document.createElement("td"); actionCell.appendChild(actionsFor(row)); tr.appendChild(actionCell); body.appendChild(tr);
          });
          if (!rows.length) { const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=10;td.textContent="No payment rows match these filters.";tr.appendChild(td);body.appendChild(tr); }
          wrap.appendChild(table); target.appendChild(wrap);
        }
        function renderMoneyVendors() {
          const target=$a("moneyVendorsTable"); if(!target)return; target.replaceChildren();
          const wrap=document.createElement("div"),table=document.createElement("table"),head=document.createElement("thead"),header=document.createElement("tr"),body=document.createElement("tbody");wrap.className="money-center-table-wrap";table.className="money-center-table";
          const vendorRows=moneyCenterData?.vendors||[],pageKey=target.id||"money-vendors",pageSize=moneyTablePageSizes.get(pageKey)||10,pageCount=Math.max(1,Math.ceil(vendorRows.length/pageSize)),pageIndex=Math.min(moneyTablePageIndexes.get(pageKey)||0,pageCount-1),start=pageIndex*pageSize,pageRows=vendorRows.slice(start,start+pageSize);moneyTablePageIndexes.set(pageKey,pageIndex);
          const controls=document.createElement("div");controls.className="admin-table-pagination money-table-pagination";const sizeLabel=document.createElement("label");sizeLabel.className="admin-table-pagination__size";const sizeSelect=document.createElement("select");sizeSelect.className="admin-data-page-size";sizeSelect.setAttribute("aria-label","Rows per page");[10,25,50,100].forEach(size=>{const option=document.createElement("option");option.value=String(size);option.textContent=String(size);sizeSelect.appendChild(option);});sizeSelect.value=String(pageSize);const rowCount=document.createElement("small");rowCount.className="admin-data-search-info";rowCount.textContent=`Showing ${vendorRows.length?start+1:0}–${Math.min(start+pageSize,vendorRows.length)} of ${vendorRows.length} row(s).`;sizeLabel.append(rowCount,sizeSelect);const previous=document.createElement("button");previous.type="button";previous.textContent="Previous";previous.disabled=pageIndex===0;const pageInfo=document.createElement("span");pageInfo.textContent=`Page ${pageIndex+1} of ${pageCount}`;const next=document.createElement("button");next.type="button";next.textContent="Next";next.disabled=start+pageSize>=vendorRows.length;controls.append(sizeLabel,previous,pageInfo,next);wrap.appendChild(controls);sizeSelect.addEventListener("change",()=>{moneyTablePageSizes.set(pageKey,Number(sizeSelect.value)||10);moneyTablePageIndexes.set(pageKey,0);renderMoneyCenter();});previous.addEventListener("click",()=>{moneyTablePageIndexes.set(pageKey,Math.max(0,pageIndex-1));renderMoneyCenter();});next.addEventListener("click",()=>{moneyTablePageIndexes.set(pageKey,pageIndex+1);renderMoneyCenter();});
          ["Operator","Onboarding","Cashfree vendor","Cashfree status","Settlement frequency","Actions"].forEach(label=>{const th=document.createElement("th");th.textContent=label;header.appendChild(th);});head.appendChild(header);table.append(head,body);
          pageRows.forEach((vendor)=>{
            const tr=document.createElement("tr");
            [vendor.operator_name,vendor.onboarding_status,vendor.cashfree_vendor_id||"Not registered",vendor.cashfree_vendor_status||"Not registered"].forEach((value,index)=>{const td=document.createElement("td");td.textContent=String(value||"—");if(index===3){const pill=document.createElement("span");pill.className="money-status-pill "+moneyStatusClass(value||"");pill.textContent=String(value||"Not registered");td.replaceChildren(pill);}tr.appendChild(td);});
            const scheduleCell=document.createElement("td"),select=document.createElement("select");select.className="money-vendor-schedule";select.setAttribute("aria-label","Settlement schedule for "+vendor.operator_name);
            [[1,"T+1 · 11 AM (default)"],[8,"Instant option 8"],[9,"Instant option 9"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=String(value);option.textContent=label;select.appendChild(option);});select.value=String([1,8,9].includes(Number(vendor.cashfree_schedule_option))?vendor.cashfree_schedule_option:1);scheduleCell.appendChild(select);tr.appendChild(scheduleCell);
            const actionsCell=document.createElement("td"),actions=document.createElement("div");actions.className="money-vendor-actions";
            const register=document.createElement("button");register.type="button";register.className="row-action is-positive";register.textContent=vendor.cashfree_vendor_id?"Refresh vendor":"Register vendor";register.disabled=vendor.onboarding_status!=="verified";register.onclick=async()=>{register.disabled=true;try{const result=await adminBusRequest("/functions/v1/cashfree-register-operator",{method:"POST",body:JSON.stringify({operator_id:vendor.operator_id})});moneyCenterMessage(`Cashfree vendor ${result.status||"refreshed"} for ${vendor.operator_name}. ${result.released_settlements||0} held settlement(s) released.${result.more_held_settlements?" Refresh again to release the remaining held settlements.":""}`,"success");await loadMoneyCenter(false);}catch(error){moneyCenterMessage("Vendor action failed: "+error.message,"error");register.disabled=false;}};
            const save=document.createElement("button");save.type="button";save.className="row-action is-positive";save.textContent="Save schedule";save.disabled=!vendor.cashfree_vendor_id||String(vendor.cashfree_vendor_status).toUpperCase()!=="ACTIVE";save.onclick=async()=>{save.disabled=true;try{await moneyCenterCall("set_schedule",{operator_id:vendor.operator_id,schedule_option:Number(select.value)});moneyCenterMessage("Cashfree settlement frequency updated for "+vendor.operator_name+".","success");await loadMoneyCenter(false);}catch(error){moneyCenterMessage("Schedule update failed: "+error.message,"error");save.disabled=false;}};
            actions.append(register,save);actionsCell.appendChild(actions);tr.appendChild(actionsCell);body.appendChild(tr);
          });
          if(!vendorRows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=6;td.textContent="No operator onboarding profiles found.";tr.appendChild(td);body.appendChild(tr);}
          wrap.appendChild(table);target.appendChild(wrap);
        }
        function renderMoneyCenter() {
          if(!moneyCenterData)return;const rows=filteredMoneyPayments(),paid=rows.filter(row=>String(row.payment_status).toUpperCase()==="SUCCESS"),sum=(list,key)=>list.reduce((total,row)=>total+Number(row[key]||0),0);
          const byStatus=(status)=>paid.filter(row=>row.settlement_status===status);
          const pending=["awaiting_payment","waiting_window","ready","processing","blocked"].flatMap(status=>byStatus(status));
          const submitted=byStatus("submitted"),settled=byStatus("settled"),attention=[...byStatus("failed"),...byStatus("blocked"),...rows.filter(row=>row.settlement_status==="not_linked")];
          $a("moneyCommissionSummary").textContent=`Platform fee ${Number(moneyCenterData.platform_commission_percent).toFixed(0)}% · Operator share ${(100-Number(moneyCenterData.platform_commission_percent)).toFixed(0)}%`;
          $a("moneyTotalCollected").textContent=moneyCurrency(sum(paid,"amount"));$a("moneyPaidCount").textContent=`${paid.length} paid orders`;
          $a("moneyPlatformTotal").textContent=moneyCurrency(sum(paid,"platform_commission_amount"));$a("moneyOperatorTotal").textContent=moneyCurrency(sum(paid,"operator_amount"));
          $a("moneyPendingCount").textContent=String(pending.length);$a("moneyPendingAmount").textContent=moneyCurrency(sum(pending,"operator_amount"))+" operator share";
          $a("moneySubmittedCount").textContent=String(submitted.length);$a("moneySubmittedAmount").textContent=moneyCurrency(sum(submitted,"operator_amount"))+" operator share";
          $a("moneySettledCount").textContent=`${settled.length} / ${attention.length}`;$a("moneySettledAmount").textContent=moneyCurrency(sum(settled,"operator_amount"))+" settled";
          renderMoneyRows($a("moneyOverviewTable"),rows);renderMoneyRows($a("moneyPaymentsTable"),rows);renderMoneyRows($a("moneyReportsTable"),rows);renderMoneyVendors();
          $a("moneyReportsSummary").replaceChildren(...[
            `${rows.length} orders`,`${paid.length} paid`,`${moneyCurrency(sum(paid,"amount"))} collected`,`${moneyCurrency(sum(paid,"platform_commission_amount"))} platform commission`,`${moneyCurrency(sum(paid,"operator_amount"))} operator share`,`${settled.length} settled`,`${attention.length} need attention`
          ].map(value=>{const item=document.createElement("span");item.textContent=value;return item;}));
          moneyCenterMessage(`Loaded ${rows.length} payment orders and ${(moneyCenterData.vendors||[]).length} operator vendor profiles.`,"");
        }
        async function loadMoneyCenter(showLoading = true) {
          if(showLoading)moneyCenterMessage("Loading Cashfree payment and settlement reports…");
          try { moneyCenterData=await moneyCenterCall("dashboard");renderMoneyCenter(); }
          catch(error){moneyCenterMessage("Could not load payments and settlements: "+error.message,"error");}
        }
        document.querySelectorAll("[data-money-tab]").forEach((button)=>button.addEventListener("click",()=>{
          document.querySelectorAll("[data-money-tab]").forEach((tab)=>{const active=tab===button;tab.classList.toggle("is-active",active);tab.setAttribute("aria-selected",String(active));});
          document.querySelectorAll("[data-money-panel]").forEach((panel)=>{const active=panel.dataset.moneyPanel===button.dataset.moneyTab;panel.classList.toggle("is-active",active);panel.hidden=!active;});
        }));
        ["moneyDateFrom","moneyDateTo","moneySearch","moneyPaymentFilter","moneySettlementFilter"].forEach((id)=>$a(id)?.addEventListener("input",renderMoneyCenter));
        $a("refreshMoneyCenter")?.addEventListener("click",()=>loadMoneyCenter());
        $a("processDueMoneySettlements")?.addEventListener("click",async(event)=>{const button=event.currentTarget;button.disabled=true;try{const result=await moneyCenterCall("process_due");moneyCenterMessage(`Processed ${result.processed||0} due settlement item(s).`,"success");await loadMoneyCenter(false);}catch(error){moneyCenterMessage("Queue action failed: "+error.message,"error");}finally{button.disabled=false;}});
        $a("exportMoneyReport")?.addEventListener("click",()=>{
          const rows=filteredMoneyPayments(),columns=["created_at","order_id","pnr","operator_name","payment_status","amount","platform_commission_percent","platform_commission_amount","operator_amount","settlement_status","cashfree_settlement_id","settlement_utr","settlement_time"];
          const csv=[columns.join(","),...rows.map(row=>columns.map(key=>`"${String(row[key]??"").replaceAll('"','""')}"`).join(","))].join("\r\n");
          const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"})),link=document.createElement("a");link.href=url;link.download="bustrip-payment-settlement-report.csv";link.click();URL.revokeObjectURL(url);
        });

        window.resetBusTripAdminWorkflow = () => {
          adminEditors.forEach(({ close }) => close(true));
          resetOperatorOnboarding();
        };

        /* ADMIN SIDEBAR NAVIGATION */
        const adminNavButtons = document.querySelectorAll(".admin-nav-btn");
        const adminNavGroups = [...document.querySelectorAll(".admin-nav-group")];
        const adminNavMobileQuery = window.matchMedia("(max-width: 760px)");
        const adminNavMenu = $a("adminNavMenu");
        const adminMenuToggle = document.querySelector(".admin-menu-toggle");
        const setAdminMenuExpanded = (expanded) => {
          if (!adminNavMenu || !adminMenuToggle) return;
          adminNavMenu.hidden = adminNavMobileQuery.matches && !expanded;
          adminMenuToggle.setAttribute("aria-expanded", String(expanded));
          adminMenuToggle.setAttribute(
            "aria-label",
            expanded ? "Hide navigation menu" : "Show navigation menu",
          );
        };
        const syncAdminNavGroups = () => {
          adminNavGroups.forEach((group, index) => {
            group.open = !adminNavMobileQuery.matches || index === 0;
          });
          setAdminMenuExpanded(true);
        };
        syncAdminNavGroups();
        adminNavMobileQuery.addEventListener("change", syncAdminNavGroups);
        adminMenuToggle?.addEventListener("click", () => {
          setAdminMenuExpanded(adminNavMenu?.hidden ?? false);
        });
        const adminViews = document.querySelectorAll(".admin-section-view");
        $a("refreshOperatorRouteRequests")?.addEventListener("click", loadOperatorRouteChangeRequests);

        adminNavButtons.forEach((button) => {
          button.addEventListener("click", () => {
            const target = button.dataset.adminTarget;
            window.resetBusTripAdminWorkflow?.();

            if (adminNavMobileQuery.matches) {
              const selectedGroup = button.closest(".admin-nav-group");
              adminNavGroups.forEach((group) => {
                group.open = group === selectedGroup;
              });
            }

            adminNavButtons.forEach((item) => {
              item.classList.toggle("active", item === button);
            });

            adminViews.forEach((view) => {
              view.classList.toggle(
                "active",
                view.dataset.adminView === target,
              );
            });
            if (
              target === "reports" &&
              allAdminReportRows === null &&
              refreshReportsButton
            )
              refreshReportsButton.click();
            if (target === "home-promo") loadAdminHomePromo();
            if (target === "operator-requests") loadOperatorRouteChangeRequests();
            if (target === "payments-settlements") loadMoneyCenter();
            if (target === "customers") loadCustomers(true);
            if (target === "customer-batua") loadCustomerBatua(true);

            if (window.matchMedia("(max-width: 760px)").matches) {
              const sidebar = button.closest(".admin-sidebar");
              if (sidebar) {
                const sidebarRect = sidebar.getBoundingClientRect();
                const buttonRect = button.getBoundingClientRect();
                sidebar.scrollTo({
                  left: Math.max(
                    0,
                    sidebar.scrollLeft +
                      buttonRect.left -
                      sidebarRect.left -
                      (sidebar.clientWidth - button.clientWidth) / 2,
                  ),
                  behavior: "smooth",
                });
              }
            }
          });
        });

        // QUICK ACTION BUTTONS
        document.querySelectorAll(".quick-action-btn").forEach((button) => {
          button.addEventListener("click", () => {
            const target = button.dataset.adminTarget;
            const navButton = document.querySelector(
              '.admin-nav-btn[data-admin-target="' + target + '"]',
            );

            if (navButton) {
              navButton.click();
            }
          });
        });
        // Also load after successful admin login when the panel is opened.
        const panel = $a("adminPanel");
        if (panel) {
          new MutationObserver(() => {
            if (!panel.hidden && getAdminAccessToken()) loadAll();
          }).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
        }
      })();
