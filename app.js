const PRICES = {
    Single: 85,
    Solo: 85,
    Duo: 160,
    Quadro: 300,
    "Crinkles (15pcs)": 140
};

const $ = id => document.getElementById(id);

const money = n =>
    new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP"
    }).format(Number(n) || 0);

let orders = [];
let db = null;
let channel = null;
let paymentMode = "custom";
let itemCounter = 0;
let realtimeRefreshTimer = null;
let loadOrdersRequest = 0;

const modal = $("modal");

// ==========================================
// CONNECTION
// ==========================================

function connection(msg, kind = "") {
    const el = $("connection");
    if (!el) return;

    el.textContent = msg;
    el.className = "connection " + kind;
}

// ==========================================
// HELPERS
// ==========================================

function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[c]));
}

function toast(message) {
    $("toast").textContent = message;
    $("toast").classList.add("show");

    setTimeout(() => {
        $("toast").classList.remove("show");
    }, 2500);
}

function formatDate(value) {
    if (!value) return "Not scheduled";

    const parts = String(value).slice(0, 10).split("-");

    if (parts.length !== 3) return value;

    const [year, month, day] = parts.map(Number);

    return new Date(year, month - 1, day).toLocaleDateString(
        "en-PH",
        {
            month: "short",
            day: "numeric",
            year: "numeric"
        }
    );
}

function getTotal(order) {
    return Number(order.total) || 0;
}

function getPaid(order) {
    return Math.min(
        getTotal(order),
        Math.max(0, Number(order.amount_paid) || 0)
    );
}

function getBalance(order) {
    return Math.max(0, getTotal(order) - getPaid(order));
}

function getItems(order) {
    return Array.isArray(order.order_items)
        ? order.order_items
        : [];
}

function getSubtotal(order) {
    return Number(order.subtotal ?? order.total) || 0;
}

function getDiscount(order) {
    const subtotal = getSubtotal(order);

    if (order.discount_type === "percent") {
        return subtotal * Math.min(
            100,
            Math.max(0, Number(order.discount_value) || 0)
        ) / 100;
    }

    return Math.min(
        subtotal,
        Math.max(0, Number(order.discount_value) || 0)
    );
}

function getItemLabel(type) {
    return type === "Single" ? "Solo" : type;
}

// ==========================================
// ORDER ITEM BUILDER
// ==========================================

function addItem(item = null) {
    itemCounter++;

    const id = itemCounter;
    const container = $("itemsContainer");

    const selectedType = item?.type || "Single";
    const quantity = Number(item?.quantity) || 1;

    const html = `
        <div class="order-item" data-item-id="${id}">
            <div class="order-item-top">
                <b>Item ${id}</b>
                <button type="button" class="remove-item"
                    data-remove-item="${id}">
                    ✕ Remove
                </button>
            </div>

            <div class="item-fields">
                <label>
                    Type
                    <select class="item-type" required>
                        <option value="Single" ${["Single", "Solo"].includes(selectedType) ? "selected" : ""}>Solo — ₱85</option>
                        <option value="Duo" ${selectedType === "Duo" ? "selected" : ""}>Duo — ₱160</option>
                        <option value="Quadro" ${selectedType === "Quadro" ? "selected" : ""}>Quadro — ₱300</option>
                        <option value="Crinkles (15pcs)" ${selectedType === "Crinkles (15pcs)" ? "selected" : ""}>Crinkles (15pcs) — ₱140</option>
                    </select>
                </label>

                <label>
                    Quantity
                    <input class="item-quantity" type="number"
                        min="1" step="1" value="${quantity}" required>
                </label>
            </div>

            <div class="item-subtotal">
                <span>Item subtotal</span>
                <b class="item-subtotal-value">${money(0)}</b>
            </div>
        </div>
    `;

    container.insertAdjacentHTML("beforeend", html);

    const row = container.querySelector(
        `[data-item-id="${id}"]`
    );

    row.querySelector(".item-type").addEventListener("change", preview);
    row.querySelector(".item-quantity").addEventListener("input", preview);

    updateItemCount();
    preview();
}

function removeItem(id) {
    const rows = document.querySelectorAll(".order-item");

    if (rows.length <= 1) {
        toast("An order must have at least one item.");
        return;
    }

    const row = document.querySelector(
        `[data-item-id="${id}"]`
    );

    if (row) {
        row.remove();
        updateItemLabels();
        updateItemCount();
        preview();
    }
}

function updateItemLabels() {
    document.querySelectorAll(".order-item").forEach((row, index) => {
        row.querySelector(".order-item-top b").textContent =
            `Item ${index + 1}`;
    });
}

function updateItemCount() {
    const count = document.querySelectorAll(".order-item").length;

    $("itemsCount").textContent =
        `${count} ${count === 1 ? "item" : "items"}`;
}

function collectItems() {
    return [...document.querySelectorAll(".order-item")].map(row => {
        const type = row.querySelector(".item-type").value;
        const quantity = Number(
            row.querySelector(".item-quantity").value
        );

        const unitPrice = PRICES[type] || 0;

        return {
            type,
            quantity,
            unit_price: unitPrice,
            subtotal: unitPrice * quantity
        };
    });
}

function calculateSubtotal() {
    return collectItems().reduce(
        (sum, item) => sum + item.subtotal,
        0
    );
}

// ==========================================
// DISCOUNT
// ==========================================

function calculateDiscount(subtotal) {
    const value = Math.max(
        0,
        Number($("discountValue").value) || 0
    );

    if ($("discountType").value === "percent") {
        return subtotal * Math.min(100, value) / 100;
    }

    return Math.min(subtotal, value);
}

function getCurrentTotal() {
    const subtotal = calculateSubtotal();
    const discount = calculateDiscount(subtotal);

    return Math.max(0, subtotal - discount);
}

// ==========================================
// PRICE PREVIEW
// ==========================================

function preview() {
    const items = collectItems();

    items.forEach((item, index) => {
        const row = document.querySelectorAll(".order-item")[index];

        if (row) {
            row.querySelector(".item-subtotal-value").textContent =
                money(item.subtotal);
        }
    });

    const subtotal = items.reduce(
        (sum, item) => sum + item.subtotal,
        0
    );

    const discount = calculateDiscount(subtotal);
    const total = Math.max(0, subtotal - discount);

    $("subtotalPreview").textContent = money(subtotal);
    $("discountPreview").textContent = "−" + money(discount);
    $("total").textContent = money(total);

    paymentPreview();
}

$("addItem").onclick = () => addItem();

$("itemsContainer").addEventListener("click", event => {
    const button = event.target.closest("[data-remove-item]");

    if (button) {
        removeItem(Number(button.dataset.removeItem));
    }
});

$("discountType").addEventListener("change", preview);
$("discountValue").addEventListener("input", preview);

// ==========================================
// PAYMENT SYSTEM
// ==========================================

function setPaymentMode(mode) {
    paymentMode = mode;

    $("halfPayment").classList.toggle(
        "active",
        mode === "half"
    );

    $("customPayment").classList.toggle(
        "active",
        mode === "custom"
    );

    if (mode === "half") {
        $("amountPaid").value =
            (getCurrentTotal() * 0.5).toFixed(2);
    }

    paymentPreview();
}

function updatePaymentVisibility() {
    const isPartial = $("status").value === "Partial";

    $("paymentSection").hidden = !isPartial;

    if (isPartial) {
        paymentPreview();
    }
}

function paymentPreview() {
    const total = getCurrentTotal();

    let paid = Number($("amountPaid").value) || 0;

    paid = Math.max(0, Math.min(total, paid));

    $("paidPreview").textContent = money(paid);
    $("balancePreview").textContent = money(total - paid);
}

$("status").addEventListener("change", updatePaymentVisibility);

$("amountPaid").addEventListener("input", () => {
    paymentMode = "custom";

    $("halfPayment").classList.remove("active");
    $("customPayment").classList.add("active");

    paymentPreview();
});

$("halfPayment").onclick = () => setPaymentMode("half");

$("customPayment").onclick = () => {
    setPaymentMode("custom");
    $("amountPaid").focus();
};

// ==========================================
// PRODUCTION SCHEDULE
// ==========================================

function toLocalDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function getProductionDate(deliveryDate) {
    if (!deliveryDate) return null;

    const parts = String(deliveryDate)
        .slice(0, 10)
        .split("-")
        .map(Number);

    if (
        parts.length !== 3 ||
        parts.some(value => !Number.isFinite(value)) ||
        !parts[0] ||
        parts[1] < 1 ||
        parts[1] > 12 ||
        parts[2] < 1 ||
        parts[2] > 31
    ) {
        return null;
    }

    const date = new Date(Date.UTC(
        parts[0],
        parts[1] - 1,
        parts[2] - 1
    ));

    return [
        date.getUTCFullYear(),
        String(date.getUTCMonth() + 1).padStart(2, "0"),
        String(date.getUTCDate()).padStart(2, "0")
    ].join("-");
}

function getPiecesPerOrder(type) {
    const normalizedType = String(type || "").trim().toLowerCase();

    const pieces = {
        single: 1,
        solo: 1,
        duo: 2,
        quadro: 4,
        "crinkles (15pcs)": 15
    };

    return pieces[normalizedType] || 0;
}

function getProductionBreakdown(order) {
    const items = getItems(order);

    const result = {
        brookie: 0,
        crinkles: 0
    };

    function addItem(type, quantity) {
        const normalizedType = String(type || "")
            .trim()
            .toLowerCase();

        const packQuantity = Math.max(
            0,
            Number(quantity) || 0
        );

        if (packQuantity <= 0) return;

        const pieces = getPiecesPerOrder(type);

        if (normalizedType.includes("crinkles")) {
            result.crinkles += packQuantity * pieces;
        } else if (
            ["single", "solo", "duo", "quadro"].includes(normalizedType)
        ) {
            result.brookie += packQuantity * pieces;
        }
    }

    if (items.length) {
        items.forEach(item => {
            addItem(item.type, item.quantity);
        });
    } else {
        addItem(order.type, order.quantity);
    }

    return result;
}

function renderProductionSchedule() {
    const container = $("productionSchedule");

    if (!container) {
        console.error(
            "Production Schedule element not found. Check the HTML ID: productionSchedule"
        );
        return;
    }

    const today = toLocalDateKey(new Date());
    const schedule = new Map();

    orders.forEach(order => {
        const productionDate = getProductionDate(order.delivery_date);

        if (!productionDate || productionDate < today) return;

        const breakdown = getProductionBreakdown(order);

        if (
            breakdown.brookie <= 0 &&
            breakdown.crinkles <= 0
        ) {
            return;
        }

        if (!schedule.has(productionDate)) {
            schedule.set(productionDate, {
                brookie: 0,
                crinkles: 0
            });
        }

        const daily = schedule.get(productionDate);

        daily.brookie += breakdown.brookie;
        daily.crinkles += breakdown.crinkles;
    });

    const entries = [...schedule.entries()]
        .sort(([dateA], [dateB]) =>
            dateA.localeCompare(dateB)
        );

    if (!entries.length) {
        container.innerHTML = `
            <div class="production-empty">
                <span class="production-empty-icon">🍪</span>
                <b>No upcoming production</b>
                <small>
                    Orders with delivery dates will appear here
                    one day before delivery.
                </small>
            </div>
        `;
        return;
    }

    container.innerHTML = entries.map(
        ([productionDate, quantity]) => {

            const [year, month, day] =
                productionDate.split("-").map(Number);

            const delivery = new Date(
                Date.UTC(year, month - 1, day + 1)
            );

            const deliveryDate = [
                delivery.getUTCFullYear(),
                String(delivery.getUTCMonth() + 1).padStart(2, "0"),
                String(delivery.getUTCDate()).padStart(2, "0")
            ].join("-");

            return `
                <div class="production-row production-row-breakdown">

                    <div class="production-date-info">
                        <b>${safe(formatDate(productionDate))}</b>
                        <small>
                            For delivery on ${safe(formatDate(deliveryDate))}
                        </small>
                    </div>

                    <div class="production-breakdown">

                        <div class="production-product brookie-card">
                            <span class="production-product-name">
                                Brookie
                            </span>

                            <strong>
                                ${quantity.brookie.toLocaleString("en-PH")}
                            </strong>

                            <small>pcs</small>
                        </div>

                        <div class="production-product crinkles-card">
                            <span class="production-product-name">
                                Crinkles
                            </span>

                            <strong>
                                ${quantity.crinkles.toLocaleString("en-PH")}
                            </strong>

                            <small>pcs</small>
                        </div>

                    </div>
                </div>
            `;
        }
    ).join("");
}

// ==========================================
// RENDER ORDERS
// ==========================================

function render() {
    const search = $("search").value.toLowerCase().trim();
    const filter = $("filter").value;

    const filteredOrders = orders.filter(order => {
        const matchesFilter =
            filter === "All" || order.status === filter;

        const matchesSearch =
            `${order.customer} ${order.order_no}`
                .toLowerCase()
                .includes(search);

        return matchesFilter && matchesSearch;
    });

    $("count").textContent = orders.length;

    const totalSales = orders.reduce(
        (sum, order) => sum + getTotal(order),
        0
    );

    const paidAmount = orders.reduce(
        (sum, order) => sum + getPaid(order),
        0
    );

    const unpaidAmount = orders.reduce(
        (sum, order) => sum + getBalance(order),
        0
    );

    $("qtysum").textContent = money(paidAmount);
    $("sales").textContent = money(totalSales);
    $("unpaid").textContent = money(unpaidAmount);

    renderProductionSchedule();

    $("rows").innerHTML = filteredOrders.map(order => {
        const paid = getPaid(order);
        const balance = getBalance(order);
        const items = getItems(order);

        const itemHtml = items.length
            ? items.map(item => `
                <span>
                    ${safe(getItemLabel(item.type))}
                    <small>× ${Number(item.quantity) || 0}</small>
                </span>
            `).join("")
            : `<span>${safe(getItemLabel(order.type || "—"))}</span>`;

        return `
            <tr>
                <td class="oid">${safe(order.order_no)}</td>

                <td>
                    <span class="customer">${safe(order.customer)}</span>
                    <br>
                    <small>${safe(formatDate(order.created_at))}</small>
                </td>

                <td>${safe(formatDate(order.delivery_date))}</td>

                <td>
                    <div class="order-item-list">
                        ${itemHtml}
                    </div>
                </td>

                <td>${money(getSubtotal(order))}</td>

                <td>
                    <span class="discount-text">
                        ${getDiscount(order) > 0
                            ? "−" + money(getDiscount(order))
                            : "—"}
                    </span>
                </td>

                <td class="money">${money(order.total)}</td>

                <td>
                    <div class="payment-cell">
                        <span class="pill ${safe(String(order.status).toLowerCase())}">
                            ${safe(order.status)}
                        </span>

                        ${order.status !== "Unpaid" ? `
                            <strong>${money(paid)} paid</strong>
                        ` : ""}

                        ${balance > 0 && order.status !== "Unpaid" ? `
                            <small>${money(balance)} remaining</small>
                        ` : ""}
                    </div>
                </td>

                <td>
                    <div class="actions-cell">
                        <button type="button" class="small edit"
                            data-edit="${safe(order.id)}">
                            ✎ Edit
                        </button>

                        <button type="button" class="small del"
                            data-del="${safe(order.id)}">
                            ✕
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");

    $("empty").style.display =
        filteredOrders.length ? "none" : "block";

    $("rows").style.display =
        filteredOrders.length ? "table-row-group" : "none";
}

// ==========================================
// OPEN ORDER FORM
// ==========================================

function openForm(order = null) {
    $("form").reset();

    $("editid").value = order?.id ?? "";

    $("formtitle").textContent =
        order ? "Edit Order" : "Add New Order";

    $("save").textContent =
        order ? "Update Order" : "Save Order";

    $("customer").value = order?.customer || "";
    $("status").value = order?.status || "Unpaid";
    $("notes").value = order?.notes || "";
    $("deliveryDate").value = order?.delivery_date || "";

    $("discountType").value =
        order?.discount_type || "amount";

    $("discountValue").value =
        Number(order?.discount_value) || 0;

    $("amountPaid").value =
        order ? getPaid(order) : "";

    paymentMode = "custom";

    $("halfPayment").classList.remove("active");
    $("customPayment").classList.add("active");

    $("itemsContainer").innerHTML = "";
    itemCounter = 0;

    const existingItems = getItems(order || {});

    if (existingItems.length) {
        existingItems.forEach(item => addItem(item));
    } else if (order) {
        addItem({
            type: order.type || "Single",
            quantity: order.quantity || 1
        });
    } else {
        addItem();
    }

    preview();
    updatePaymentVisibility();

    modal.showModal();
}

// ==========================================
// LOAD ORDERS
// ==========================================

async function loadOrders() {
    if (!db) return;

    const requestId = ++loadOrdersRequest;

    const { data, error } = await db
        .from("orders")
        .select("*, order_items(*)")
        .order("created_at", { ascending: false });

    if (requestId !== loadOrdersRequest) return;

    if (error) {
        connection("Database error: " + error.message, "err");
        console.error("LOAD ORDERS ERROR:", error);
        return;
    }

    orders = data || [];

    console.log("UPDATED ORDERS:", orders);

    console.log(
        "PRODUCTION BREAKDOWN:",
        orders.map(order => ({
            order: order.order_no,
            deliveryDate: order.delivery_date,
            productionDate: getProductionDate(order.delivery_date),
            items: getItems(order),
            breakdown: getProductionBreakdown(order)
        }))
    );

    render();

    connection(
        "● Connected · Cloud data is up to date",
        "ok"
    );
}

function scheduleRealtimeRefresh() {
    if (realtimeRefreshTimer) {
        clearTimeout(realtimeRefreshTimer);
    }

    realtimeRefreshTimer = setTimeout(() => {
        realtimeRefreshTimer = null;
        loadOrders();
    }, 1000);
}

// ==========================================
// GENERATE ORDER NUMBER
// ==========================================

function orderNumber() {
    const date = new Date();

    const prefix =
        `ORD-${String(date.getFullYear()).slice(-2)}` +
        `${String(date.getMonth() + 1).padStart(2, "0")}-`;

    const existingNumbers = orders
        .filter(order =>
            (order.order_no || "").startsWith(prefix)
        )
        .map(order =>
            Number(order.order_no.split("-").pop()) || 0
        );

    const nextNumber =
        Math.max(0, ...existingNumbers) + 1;

    return prefix + String(nextNumber).padStart(3, "0");
}

// ==========================================
// INITIALIZE SUPABASE
// ==========================================

async function start() {
    if (
        !window.supabase ||
        !window.SUPABASE_CONFIG ||
        !SUPABASE_CONFIG.url ||
        !SUPABASE_CONFIG.anonKey ||
        SUPABASE_CONFIG.url.includes("YOUR_")
    ) {
        connection(
            "Setup required: check your Supabase configuration.",
            "err"
        );

        $("add").disabled = true;
        $("emptyAdd").disabled = true;

        return;
    }

    db = window.supabase.createClient(
        SUPABASE_CONFIG.url,
        SUPABASE_CONFIG.anonKey
    );

    await loadOrders();

    channel = db
        .channel("public-order-tracker-changes")
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "orders"
            },
            () => scheduleRealtimeRefresh()
        )
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "order_items"
            },
            () => scheduleRealtimeRefresh()
        )
        .subscribe(status => {
            if (status === "SUBSCRIBED") {
                connection(
                    "● Connected · Live updates enabled",
                    "ok"
                );

                scheduleRealtimeRefresh();
                return;
            }

            if (
                status === "CHANNEL_ERROR" ||
                status === "TIMED_OUT" ||
                status === "CLOSED"
            ) {
                connection(
                    "Realtime connection interrupted. Refresh to reconnect.",
                    "err"
                );
            }
        });
}

// ==========================================
// ADD / CLOSE MODAL
// ==========================================

$("add").onclick = () => openForm();
$("emptyAdd").onclick = () => openForm();

$("close").onclick = () => modal.close();
$("cancel").onclick = () => modal.close();

$("search").oninput = render;
$("filter").onchange = render;

// ==========================================
// SAVE / UPDATE ORDER
// ==========================================

$("form").onsubmit = async event => {
    event.preventDefault();

    if (!db) return;

    const id = $("editid").value;
    const customer = $("customer").value.trim();
    const status = $("status").value;
    const deliveryDate = $("deliveryDate").value;

    const items = collectItems();

    if (!customer) {
        toast("Please enter customer name.");
        return;
    }

    if (!items.length) {
        toast("Please add at least one order item.");
        return;
    }

    for (const item of items) {
        if (!PRICES[item.type]) {
            toast("Invalid order type.");
            return;
        }

        if (!Number.isInteger(item.quantity) || item.quantity < 1) {
            toast("Please enter a valid quantity for every item.");
            return;
        }
    }

    const subtotal = items.reduce(
        (sum, item) => sum + item.subtotal,
        0
    );

    const discountType = $("discountType").value;
    const discountValue = Math.max(
        0,
        Number($("discountValue").value) || 0
    );

    if (discountType === "percent" && discountValue > 100) {
        toast("Percentage discount cannot exceed 100%.");
        return;
    }

    if (discountType === "amount" && discountValue > subtotal) {
        toast("Discount cannot exceed the subtotal.");
        return;
    }

    const discountAmount = discountType === "percent"
        ? subtotal * discountValue / 100
        : discountValue;

    const total = Math.max(0, subtotal - discountAmount);

    let amountPaid = 0;

    if (status === "Paid") {
        amountPaid = total;
    }

    if (status === "Partial") {
        amountPaid = Number($("amountPaid").value);

        if (!Number.isFinite(amountPaid) || amountPaid <= 0) {
            toast("Please enter a valid payment amount.");
            return;
        }

        if (amountPaid >= total) {
            toast("Partial payment must be less than the total. Select Paid instead.");
            return;
        }
    }

    const totalQuantity = items.reduce(
        (sum, item) => sum + item.quantity,
        0
    );

    const legacyType = items.length === 1
        ? items[0].type
        : "Multiple Items";

    const payload = {
        customer,
        type: legacyType,
        quantity: totalQuantity,
        subtotal,
        discount_type: discountType,
        discount_value: discountValue,
        total,
        amount_paid: amountPaid,
        status,
        notes: $("notes").value.trim(),
        delivery_date: deliveryDate || null
    };

    $("save").disabled = true;

    try {
        let orderId = id;

        if (id) {
            const { data, error } = await db
                .from("orders")
                .update(payload)
                .eq("id", id)
                .select("id");

            if (error) throw error;

            if (!data || data.length === 0) {
                throw new Error("No order was updated. Check database permissions.");
            }

            const { error: deleteError } = await db
                .from("order_items")
                .delete()
                .eq("order_id", id);

            if (deleteError) throw deleteError;

        } else {
            const { data, error } = await db
                .from("orders")
                .insert({
                    ...payload,
                    order_no: orderNumber()
                })
                .select("id")
                .single();

            if (error) throw error;

            if (!data) {
                throw new Error("Order was not created.");
            }

            orderId = data.id;
        }

        const itemPayload = items.map(item => ({
            order_id: orderId,
            type: item.type,
            quantity: item.quantity,
            unit_price: item.unit_price,
            subtotal: item.subtotal
        }));

        const { error: itemError } = await db
            .from("order_items")
            .insert(itemPayload);

        if (itemError) throw itemError;

        modal.close();

        toast(id ? "Order updated!" : "Order saved!");

        // Immediately reload the complete order and item records.
        await loadOrders();

    } catch (error) {
        console.error(error);
        toast("Could not save: " + error.message);

    } finally {
        $("save").disabled = false;
    }
};


// ==========================================
// EDIT / DELETE
// ==========================================

$("rows").onclick = async event => {
    if (!db) return;

    const editButton = event.target.closest("[data-edit]");
    const deleteButton = event.target.closest("[data-del]");

    // EDIT ORDER
    if (editButton) {
        const order = orders.find(
            item => String(item.id) === String(editButton.dataset.edit)
        );

        if (order) {
            openForm(order);
        } else {
            toast("Order not found. Please refresh.");
        }

        return;
    }

    // DELETE ORDER
    if (deleteButton) {
        const orderId = deleteButton.dataset.del;

        const order = orders.find(
            item => String(item.id) === String(orderId)
        );

        if (!order) {
            toast("Order not found. Please refresh.");
            return;
        }

        const confirmed = await Swal.fire({
            title: "Delete this order?",
            text: `Are you sure you want to delete ${order.order_no}?`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, delete it",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#d9534f",
            reverseButtons: true
        });

        if (!confirmed.isConfirmed) return;

        deleteButton.disabled = true;

        try {
            // Delete child items first
            const { error: itemsError } = await db
                .from("order_items")
                .delete()
                .eq("order_id", orderId);

            if (itemsError) {
                throw itemsError;
            }

            // Delete parent order
            const { data, error } = await db
                .from("orders")
                .delete()
                .eq("id", orderId)
                .select("id");

            if (error) {
                throw error;
            }

            if (!data || data.length === 0) {
                throw new Error(
                    "Order was not deleted. Check your Supabase permissions or RLS policies."
                );
            }

            // Refresh orders and production schedule
            await loadOrders();

            await Swal.fire({
                icon: "success",
                title: "Deleted!",
                text: "Order successfully deleted.",
                timer: 1500,
                showConfirmButton: false
            });

        } catch (error) {
            console.error("DELETE ORDER ERROR:", error);

            await Swal.fire({
                icon: "error",
                title: "Delete failed",
                text: error.message || "Something went wrong."
            });

            deleteButton.disabled = false;
        }
    }
};


// ==========================================
// EXPORT CSV
// ==========================================

$("export").onclick = () => {
    if (!orders.length) {
        toast("No orders to export.");
        return;
    }

    const rows = [
        [
            "Order No",
            "Date Created",
            "Customer",
            "Delivery Date",
            "Items",
            "Subtotal",
            "Discount Type",
            "Discount Value",
            "Discount Amount",
            "Total",
            "Amount Paid",
            "Remaining Balance",
            "Status",
            "Notes"
        ]
    ];

    orders.forEach(order => {
        const items = getItems(order);

        const itemDescription = items.length
            ? items.map(item =>
                `${getItemLabel(item.type)} x ${item.quantity} (${money(item.unit_price)} each)`
            ).join("; ")
            : `${getItemLabel(order.type || "")} x ${order.quantity || 0}`;

        rows.push([
            order.order_no,
            order.created_at,
            order.customer,
            order.delivery_date || "",
            itemDescription,
            getSubtotal(order),
            order.discount_type || "amount",
            order.discount_value || 0,
            getDiscount(order),
            getTotal(order),
            getPaid(order),
            getBalance(order),
            order.status,
            order.notes
        ]);
    });

    const csv = rows
        .map(row =>
            row.map(value =>
                `"${String(value ?? "").replace(/"/g, '""')}"`
            ).join(",")
        )
        .join("\r\n");

    const url = URL.createObjectURL(
        new Blob(["\ufeff" + csv], {
            type: "text/csv;charset=utf-8;"
        })
    );

    const link = document.createElement("a");

    link.href = url;
    link.download = "orders.csv";

    link.click();

    URL.revokeObjectURL(url);

    toast("CSV exported successfully!");
};

// ==========================================
// DARK / LIGHT MODE
// ==========================================

const savedTheme =
    localStorage.getItem("order-theme") || "dark";

document.documentElement.dataset.theme = savedTheme;

function themeButton() {
    $("themeToggle").textContent =
        document.documentElement.dataset.theme === "dark"
            ? "☀️ Light"
            : "🌙 Dark";
}

themeButton();

$("themeToggle").onclick = () => {
    const nextTheme =
        document.documentElement.dataset.theme === "dark"
            ? "light"
            : "dark";

    document.documentElement.dataset.theme = nextTheme;

    localStorage.setItem("order-theme", nextTheme);

    themeButton();
};

// ==========================================
// START
// ==========================================

start();
