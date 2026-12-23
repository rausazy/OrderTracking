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

const modal = $("modal");

// ==========================================
// CONNECTION STATUS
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
    }, 2200);
}

function formatDate(value) {
    if (!value) return "Not scheduled";

    const dateValue = String(value).slice(0, 10);
    const parts = dateValue.split("-");

    if (parts.length !== 3) return value;

    const [year, month, day] = parts.map(Number);

    if (!year || !month || !day) return value;

    return new Date(year, month - 1, day).toLocaleDateString(
        "en-PH",
        {
            month: "short",
            day: "numeric",
            year: "numeric"
        }
    );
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

    $("unit").textContent = money(price);
    $("total").textContent = money(price * quantity);
}

// ==========================================
// RENDER ORDERS
// ==========================================

function render() {
    const search = $("search").value.toLowerCase();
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

    // Dashboard totals
    $("count").textContent = orders.length;

    $("qtysum").textContent = orders.reduce(
        (sum, order) => sum + Number(order.quantity || 0),
        0
    );

    $("sales").textContent = money(
        orders.reduce(
            (sum, order) => sum + Number(order.total || 0),
            0
        )
    );

    $("unpaid").textContent = money(
        orders
            .filter(order => order.status === "Unpaid")
            .reduce(
                (sum, order) => sum + Number(order.total || 0),
                0
            )
    );

    // Orders table
    $("rows").innerHTML = filteredOrders.map(order => `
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

            <td>
                ${Number(order.quantity)}
            </td>

            <td>
                ${money(PRICES[order.type])}
            </td>

            <td class="money">
                ${money(order.total)}
            </td>

            <td>
                <span class="pill ${safe(String(order.status).toLowerCase())}">
                    ${safe(order.status)}
                </span>
            </td>

            <td>
                <button
                    type="button"
                    class="small"
                    data-edit="${safe(order.id)}"
                >
                    Edit
                </button>

                <button
                    type="button"
                    class="small del"
                    data-del="${safe(order.id)}"
                >
                    Delete
                </button>
            </td>
        </tr>
    `).join("");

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

    $("customer").value =
        order?.customer || "";

    $("type").value =
        order?.type || "Single";

    $("quantity").value =
        order?.quantity || 1;

    $("status").value =
        order?.status || "Unpaid";

    $("notes").value =
        order?.notes || "";

    $("deliveryDate").value =
        order?.delivery_date || "";

    preview();

    modal.showModal();
}

// ==========================================
// LOAD ORDERS FROM SUPABASE
// ==========================================

async function loadOrders() {
    if (!db) return;

    const { data, error } = await db
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        connection(
            "Database error: " + error.message,
            "err"
        );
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
            "Setup required: add your Supabase URL and Publishable Key in supabase-config.js.",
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
// ADD ORDER BUTTONS
// ==========================================

$("add").onclick = () => openForm();

$("emptyAdd").onclick = () => openForm();

// ==========================================
// CLOSE MODAL
// ==========================================

$("close").onclick = () => modal.close();

$("cancel").onclick = () => modal.close();

// ==========================================
// PRICE EVENTS
// ==========================================

$("type").onchange = preview;

$("quantity").oninput = preview;

// ==========================================
// SEARCH AND FILTER
// ==========================================

$("search").oninput = render;

$("filter").onchange = render;

// ==========================================
// SAVE AND UPDATE ORDER
// ==========================================

$("form").onsubmit = async event => {
    event.preventDefault();

    if (!db) return;

    const customer = $("customer").value.trim();
    const type = $("type").value;
    const quantity = Number($("quantity").value);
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

    const payload = {
        customer,
        type,
        quantity,
        total: PRICES[type] * quantity,
        status: $("status").value,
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
// EDIT AND DELETE ORDERS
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
        const order = orders.find(
            item => String(item.id) === String(deleteButton.dataset.del)
        );

        if (!order) {
            toast("Order not found. Please refresh.");
            return;
        }

        const confirmed = confirm(
            `Delete ${order.order_no} for ${order.customer}?`
        );

        if (!confirmed) return;

        deleteButton.disabled = true;

        try {
            const { data, error } = await db
                .from("orders")
                .delete()
                .eq("id", order.id)
                .select();

            if (error) {
                toast("Delete failed: " + error.message);
                return;
            }

            if (!data || data.length === 0) {
                toast("Delete was not permitted or no order was found.");
                return;
            }

            toast("Order deleted!");

            await loadOrders();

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
        toast("No orders to export");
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
            order.total,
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
        new Blob(
            ["\ufeff" + csv],
            { type: "text/csv" }
        )
    );

    const link = document.createElement("a");

    link.href = url;
    link.download = "orders.csv";

    link.click();

    URL.revokeObjectURL(url);
};

// ==========================================
// DARK AND LIGHT MODE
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
// START APPLICATION
// ==========================================

start();
