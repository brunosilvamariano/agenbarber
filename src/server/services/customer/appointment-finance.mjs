export async function appointmentFinance(db, id, total) {
  const stored = await db
    .prepare(
      "SELECT f.*,c.state AS plan_payment_state FROM appointment_finance f LEFT JOIN customer_charges c ON c.id=f.plan_charge_id WHERE f.appointment_id=?",
    )
    .get(id);
  const discount =
    stored?.plan_charge_id && stored.plan_payment_state === "paid"
      ? stored.plan_discount
      : 0;
  const payable = total - discount;
  const charges = await db
    .prepare(
      "SELECT id,state,amount_cents FROM customer_charges WHERE appointment_id=?",
    )
    .all(id);
  const paid = charges
    .filter((charge) => charge.state === "paid")
    .reduce((sum, charge) => sum + charge.amount_cents, 0);
  return {
    payable_cents: payable,
    outstanding_cents: Math.max(0, payable - paid),
    payment_status:
      payable === 0
        ? "plan"
        : paid >= payable
          ? "paid"
          : charges.some(
                (charge) =>
                  charge.state === "refunded" || charge.state === "disputed",
              )
            ? "attention"
            : "pending",
    plan_name: discount ? stored.plan_name : null,
    plan_discount_cents: discount,
  };
}
