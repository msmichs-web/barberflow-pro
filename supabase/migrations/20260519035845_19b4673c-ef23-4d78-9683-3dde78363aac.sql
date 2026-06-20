DROP TRIGGER IF EXISTS trg_handle_new_transaction ON public.transactions;
DROP TRIGGER IF EXISTS a_tx_handle_new_transaction ON public.transactions;

CREATE TRIGGER a_tx_handle_new_transaction
AFTER INSERT ON public.transactions
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_transaction();