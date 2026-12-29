-- 0011: Set First Floor + Second Floor combined total to 22,000 (11,000 each)
update floors
set base_rate = 11000, updated_at = now()
where code in ('first', 'second');

notify pgrst, 'reload schema';
