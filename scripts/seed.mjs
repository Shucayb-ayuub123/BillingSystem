import pg from "pg";
import bcrypt from "bcryptjs";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("Missing DATABASE_URL. Run with: node --env-file=.env.local scripts/seed.mjs");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString, ssl: { rejectUnauthorized: false } });

const insertReturning = async (client, sql, params) => (await client.query(sql, params)).rows[0];

async function main() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existing = await client.query("SELECT COUNT(*)::int AS c FROM customers");
    if (existing.rows[0].c > 0) {
      console.log("Sample data already present. Skipping seed.");
      await client.query("ROLLBACK");
      return;
    }

    const admin = await insertReturning(
      client,
      `SELECT id FROM users WHERE role = 'admin' ORDER BY created_at LIMIT 1`
    );

    if (!admin) {
      const hash = await bcrypt.hash("admin123", 10);
      await client.query(
        `INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,'admin')`,
        ["System Administrator", "admin@billing.local", hash]
      );
    }
    const users = await client.query("SELECT id, role FROM users ORDER BY created_at");
    const adminId = users.rows.find((u) => u.role === "admin")?.id;

    for (const [name, email, role] of [
      ["Grace Manager", "manager@billing.local", "manager"],
      ["Carl Cashier", "cashier@billing.local", "cashier"],
      ["Ada Accountant", "accountant@billing.local", "accountant"],
    ]) {
      const hash = await bcrypt.hash("password123", 10);
      await client.query(
        `INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,$4)
         ON CONFLICT (email) DO NOTHING`,
        [name, email, hash, role]
      );
    }

    const categories = {};
    for (const [name, kind] of [
      ["Software", "product"],
      ["Hardware", "product"],
      ["Consulting", "service"],
      ["Support", "service"],
    ]) {
      categories[name] = (
        await insertReturning(
          client,
          `INSERT INTO categories (name, kind) VALUES ($1,$2) RETURNING id`,
          [name, kind]
        )
      ).id;
    }

    const productRows = [
      ["Cloud Starter Plan", "SKU-CLOUD-01", "Monthly cloud subscription", "Software", "service", 49, 5],
      ["Cloud Pro Plan", "SKU-CLOUD-02", "Advanced cloud subscription", "Software", "service", 149, 5],
      ["Wireless Keyboard", "SKU-HW-01", "Ergonomic wireless keyboard", "Hardware", "product", 39.99, 10],
      ["27in Monitor", "SKU-HW-02", "4K UHD monitor", "Hardware", "product", 349, 10],
      ["Onboarding Consulting", "SKU-CON-01", "Setup and onboarding package", "Consulting", "service", 500, 0],
      ["Priority Support", "SKU-SUP-01", "24/7 priority support retainer", "Support", "service", 250, 0],
    ];
    const products = [];
    for (const [name, sku, description, cat, kind, price, tax] of productRows) {
      const row = await insertReturning(
        client,
        `INSERT INTO products (name, sku, description, category_id, kind, price, tax_rate)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, name, price, tax_rate`,
        [name, sku, description, categories[cat], kind, price, tax]
      );
      products.push(row);
    }

    const customerRows = [
      ["Acme Corporation", "billing@acme.com", "+1 555-0101", "Acme Corporation", "1 Market St", "San Francisco", "USA"],
      ["Globex Inc", "accounts@globex.com", "+1 555-0102", "Globex Inc", "500 Industrial Way", "Austin", "USA"],
      ["Initech LLC", "finance@initech.com", "+1 555-0103", "Initech LLC", "77 Office Park", "Seattle", "USA"],
      ["Umbrella Health", "ap@umbrella.io", "+1 555-0104", "Umbrella Health", "12 Medical Plaza", "Boston", "USA"],
      ["Stark Industries", "payables@stark.com", "+1 555-0105", "Stark Industries", "10880 Malibu Point", "Malibu", "USA"],
    ];
    const customers = [];
    for (const c of customerRows) {
      const row = await insertReturning(
        client,
        `INSERT INTO customers (name, email, phone, company, address, city, country)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, name, email`,
        c
      );
      customers.push(row);
    }

    const settings = await client.query("SELECT invoice_prefix, next_invoice_number, default_tax_rate FROM settings WHERE id = 1");
    let seq = settings.rows[0].next_invoice_number;
    const prefix = settings.rows[0].invoice_prefix;

    const makeInvoice = async ({ customer, items, status, issueOffset, dueOffset, discountType, discountValue }) => {
      const invoiceNumber = `${prefix}-${String(seq++).padStart(5, "0")}`;
      const issueDate = new Date();
      issueDate.setDate(issueDate.getDate() - issueOffset);
      const dueDate = new Date(issueDate);
      dueDate.setDate(dueDate.getDate() + dueOffset);

      let subtotal = 0;
      let taxAmount = 0;
      for (const it of items) {
        const line = it.qty * it.price;
        subtotal += line;
        taxAmount += line * (it.tax / 100);
      }
      const discountAmount =
        discountType === "percent" ? (subtotal * discountValue) / 100 : discountValue;
      const total = Math.max(0, subtotal - discountAmount + taxAmount);

      const inv = await insertReturning(
        client,
        `INSERT INTO invoices
          (invoice_number, customer_id, status, issue_date, due_date, subtotal, discount_type, discount_value, discount_amount, tax_amount, total, amount_paid, notes, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,0,$12,$13)
         RETURNING id`,
        [
          invoiceNumber,
          customer.id,
          status,
          issueDate.toISOString().slice(0, 10),
          dueDate.toISOString().slice(0, 10),
          subtotal.toFixed(2),
          discountType,
          discountValue,
          discountAmount.toFixed(2),
          taxAmount.toFixed(2),
          total.toFixed(2),
          "Thank you for your business.",
          adminId,
        ]
      );

      let pos = 0;
      for (const it of items) {
        await client.query(
          `INSERT INTO invoice_items (invoice_id, product_id, description, quantity, unit_price, tax_rate, line_total, position)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [inv.id, it.productId, it.description, it.qty, it.price, it.tax, (it.qty * it.price).toFixed(2), pos++]
        );
      }

      if (status === "paid" || status === "partially_paid") {
        const payAmount = status === "paid" ? total : Math.round(total * 0.4 * 100) / 100;
        await client.query(
          `INSERT INTO payments (invoice_id, customer_id, amount, method, reference, paid_at, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            inv.id,
            customer.id,
            payAmount.toFixed(2),
            ["cash", "bank_transfer", "mobile_money"][Math.floor(Math.random() * 3)],
            "REF-" + Math.floor(100000 + Math.random() * 900000),
            issueDate.toISOString(),
            adminId,
          ]
        );
        await client.query(`UPDATE invoices SET amount_paid = $1 WHERE id = $2`, [payAmount.toFixed(2), inv.id]);
      }

      return inv.id;
    };

    await makeInvoice({
      customer: customers[0],
      status: "paid",
      issueOffset: 40,
      dueOffset: 15,
      discountType: "fixed",
      discountValue: 20,
      items: [
        { productId: products[1].id, description: products[1].name, qty: 2, price: 149, tax: 5 },
        { productId: products[4].id, description: products[4].name, qty: 1, price: 500, tax: 0 },
      ],
    });
    await makeInvoice({
      customer: customers[1],
      status: "pending",
      issueOffset: 5,
      dueOffset: 20,
      discountType: "percent",
      discountValue: 5,
      items: [
        { productId: products[2].id, description: products[2].name, qty: 4, price: 39.99, tax: 10 },
        { productId: products[3].id, description: products[3].name, qty: 2, price: 349, tax: 10 },
      ],
    });
    await makeInvoice({
      customer: customers[2],
      status: "overdue",
      issueOffset: 45,
      dueOffset: 10,
      discountType: "fixed",
      discountValue: 0,
      items: [
        { productId: products[0].id, description: products[0].name, qty: 6, price: 49, tax: 5 },
        { productId: products[5].id, description: products[5].name, qty: 1, price: 250, tax: 0 },
      ],
    });
    await makeInvoice({
      customer: customers[3],
      status: "partially_paid",
      issueOffset: 15,
      dueOffset: 15,
      discountType: "fixed",
      discountValue: 50,
      items: [
        { productId: products[1].id, description: products[1].name, qty: 3, price: 149, tax: 5 },
        { productId: products[5].id, description: products[5].name, qty: 2, price: 250, tax: 0 },
      ],
    });
    await makeInvoice({
      customer: customers[4],
      status: "draft",
      issueOffset: 1,
      dueOffset: 30,
      discountType: "fixed",
      discountValue: 0,
      items: [{ productId: products[4].id, description: products[4].name, qty: 1, price: 500, tax: 0 }],
    });

    await client.query(`UPDATE settings SET next_invoice_number = $1 WHERE id = 1`, [seq]);

    for (const [category, description, amount, method, vendor, daysAgo] of [
      ["Rent", "Office rent", 2500, "bank_transfer", "Skyline Properties", 35],
      ["Utilities", "Electricity and internet", 340.5, "bank_transfer", "City Utilities", 20],
      ["Salaries", "Team salaries", 12000, "bank_transfer", "Payroll", 10],
      ["Software", "SaaS subscriptions", 220, "cash", "Various", 3],
      ["Marketing", "Google Ads campaign", 800, "mobile_money", "Google", 1],
    ]) {
      const d = new Date();
      d.setDate(d.getDate() - daysAgo);
      await client.query(
        `INSERT INTO expenses (category, description, amount, expense_date, payment_method, vendor, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [category, description, amount, d.toISOString().slice(0, 10), method, vendor, adminId]
      );
    }

    await client.query("COMMIT");
    console.log("Seed complete.");
    console.log("Admin:      admin@billing.local / admin123");
    console.log("Manager:    manager@billing.local / password123");
    console.log("Cashier:    cashier@billing.local / password123");
    console.log("Accountant: accountant@billing.local / password123");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
