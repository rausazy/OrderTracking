const PRICES = {
    Single: 85,
    Duo: 160,
    Quadro: 300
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

const modal = $("modal");

// ==========================================
// CONNECTION
// ==========================================

function connection(msg, kind = "") {
    const el = $("connection");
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

// ==========================================
// PRICE PREVIEW
// ==========================================

function preview() {
    const type = $("type").value;
    const price = PRICES[type] || 0;

    const quantity = Math.max(
        1,
        Number($("quantity").value) || 1
    );

    const total = price * quantity;

    $("unit").textContent = money(price);
    $("total").textContent = money(total);

    paymentPreview();
}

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
        const total = getCurrentTotal();

        $("amountPaid").value = (total * 0.5).toFixed(2);
    }

    paymentPreview();
}

function getCurrentTotal() {
    return (PRICES[$("type").value] || 0) *
        Math.max(1, Number($("quantity").value) || 1);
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

$("type").onchange = preview;
$("quantity").oninput = preview;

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

    // DASHBOARD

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

    // TABLE

    $("rows").innerHTML = filteredOrders.map(order => {
        const paid = getPaid(order);
        const balance = getBalance(order);

        return `
            <tr>
                <td class="oid">
                    ${safe(order.order_no)}
                </td>

                <td>
                    <span class="customer">
                        ${safe(order.customer)}
                    </span>
                    <br>
                    <small>
                        ${safe(formatDate(order.created_at))}
                    </small>
                </td>

                <td>
                    ${safe(formatDate(order.delivery_date))}
                </td>

                <td>
                    <span class="pill">
                        ${safe(order.type)}
                    </span>
                </td>

                <td>${Number(order.quantity) || 0}</td>

                <td>${money(PRICES[order.type])}</td>

                <td class="money">
                    ${money(order.total)}
                </td>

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
                        <button
                            type="button"
                            class="small edit"
                            data-edit="${safe(order.id)}"
                        >
                            ✎ Edit
                        </button>

                        <button
                            type="button"
                            class="small del"
                            data-del="${safe(order.id)}"
                        >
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
    $("type").value = order?.type || "Single";
    $("quantity").value = order?.quantity || 1;
    $("status").value = order?.status || "Unpaid";
    $("notes").value = order?.notes || "";
    $("deliveryDate").value = order?.delivery_date || "";

    $("amountPaid").value =
        order ? getPaid(order) : "";

    paymentMode = "custom";

    $("halfPayment").classList.remove("active");
    $("customPayment").classList.add("active");

    preview();
    updatePaymentVisibility();

    modal.showModal();
}

// ==========================================
// LOAD ORDERS
// ==========================================

async function loadOrders() {
    if (!db) return;

    const { data, error } = await db
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        connection("Database error: " + error.message, "err");
        return;
    }

    orders = data || [];

    render();

    connection(
        "● Connected · Cloud data is up to date",
        "ok"
    );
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
        .channel("public-orders-changes")
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "orders"
            },
            () => loadOrders()
        )
        .subscribe(status => {
            if (
                status === "CHANNEL_ERROR" ||
                status === "TIMED_OUT"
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

    const customer = $("customer").value.trim();
    const type = $("type").value;
    const quantity = Number($("quantity").value);
    const status = $("status").value;
    const id = $("editid").value;

    const deliveryDate = $("deliveryDate").value;

    if (!customer) {
        toast("Please enter customer name.");
        return;
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
        toast("Please enter a valid quantity.");
        return;
    }

    if (!PRICES[type]) {
        toast("Invalid order type.");
        return;
    }

    const total = PRICES[type] * quantity;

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

    const payload = {
        customer,
        type,
        quantity,
        total,
        amount_paid: amountPaid,
        status,
        notes: $("notes").value.trim(),
        delivery_date: deliveryDate || null
    };

    $("save").disabled = true;

    try {
        let result;

        if (id) {
            result = await db
                .from("orders")
                .update(payload)
                .eq("id", id)
                .select();
        } else {
            result = await db
                .from("orders")
                .insert({
                    ...payload,
                    order_no: orderNumber()
                })
                .select();
        }

        if (result.error) {
            toast("Could not save: " + result.error.message);
            return;
        }

        if (!result.data || result.data.length === 0) {
            toast("No order was changed. Check database permissions.");
            return;
        }

        modal.close();

        toast(id ? "Order updated!" : "Order saved!");

        await loadOrders();

    } catch (error) {
        toast("Error: " + error.message);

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

    if (deleteButton) {
        const order = orders.find(
            item => String(item.id) === String(deleteButton.dataset.del)
        );

        if (!order) {
            toast("Order not found. Please refresh.");
            return;
        }

        const result = await Swal.fire({
            title: "Delete this order?",
            html: `
                <p>You are about to delete:</p>
                <strong>${safe(order.order_no)}</strong>
                <br>
                <span>${safe(order.customer)}</span>
                <br><br>
                <small>This action cannot be undone.</small>
            `,
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, delete it",
            cancelButtonText: "Cancel",
            reverseButtons: true,
            confirmButtonColor: "#d9534f",
            cancelButtonColor: "#64748b",
            focusCancel: true
        });

        if (!result.isConfirmed) return;

        deleteButton.disabled = true;

        try {
            const { data, error } = await db
                .from("orders")
                .delete()
                .eq("id", order.id)
                .select();

            if (error) {
                await Swal.fire({
                    icon: "error",
                    title: "Delete failed",
                    text: error.message
                });
                return;
            }

            if (!data || data.length === 0) {
                await Swal.fire({
                    icon: "error",
                    title: "Unable to delete",
                    text: "No order was deleted. Check database permissions."
                });
                return;
            }

            await loadOrders();

            await Swal.fire({
                icon: "success",
                title: "Deleted!",
                text: "The order has been successfully deleted.",
                timer: 1600,
                showConfirmButton: false
            });

        } catch (error) {
            toast("Delete error: " + error.message);

        } finally {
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
            "Type",
            "Quantity",
            "Unit Price",
            "Total",
            "Amount Paid",
            "Remaining Balance",
            "Status",
            "Notes"
        ],

        ...orders.map(order => [
            order.order_no,
            order.created_at,
            order.customer,
            order.delivery_date || "",
            order.type,
            order.quantity,
            PRICES[order.type],
            getTotal(order),
            getPaid(order),
            getBalance(order),
            order.status,
            order.notes
        ])
    ];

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
