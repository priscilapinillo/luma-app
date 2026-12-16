-- Descargables: el balde acepta archivos de hasta 50 MB (antes 30 MB).
-- 50 MB es el máximo por archivo que permite Supabase en el plan gratis: no se puede poner más sin pasar al plan pago.
-- El límite de Luma (100 MB en total por descargable) lo controla el servidor, no el balde.
-- Se puede correr más de una vez: siempre deja el mismo valor.
update storage.buckets
set file_size_limit = 52428800  -- 50 × 1024 × 1024
where id = 'descargables';

-- Para revisar: tiene que decir 52428800
select id, file_size_limit from storage.buckets where id = 'descargables';
