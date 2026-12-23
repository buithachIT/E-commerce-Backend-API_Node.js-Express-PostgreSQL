-- Store account emails trimmed and in lowercase, as the API now expects.
-- Accounts not converted cannot log in with the new code.
--
-- 1. See which accounts will change:
--      SELECT id, email FROM accounts WHERE email <> LOWER(TRIM(email));
--
-- 2. Find accounts that would end up with the same email.
--    Resolve these by hand first, or the UPDATE below fails and changes nothing:
--      SELECT LOWER(TRIM(email)) AS email, ARRAY_AGG(id ORDER BY id) AS ids
--      FROM accounts GROUP BY 1 HAVING COUNT(*) > 1;

UPDATE accounts
SET email = LOWER(TRIM(email))
WHERE email <> LOWER(TRIM(email));
