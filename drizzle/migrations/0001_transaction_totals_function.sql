CREATE FUNCTION public.transaction_totals(from_date date, to_date date)
RETURNS TABLE (kind text, category text, total_cents bigint)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT t.kind, t.category, sum(t.amount_cents)::bigint AS total_cents
  FROM public.transactions t
  WHERE t.occurred_on >= from_date AND t.occurred_on < to_date
  GROUP BY t.kind, t.category
$$;

REVOKE EXECUTE ON FUNCTION public.transaction_totals(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.transaction_totals(date, date) TO authenticated, service_role;