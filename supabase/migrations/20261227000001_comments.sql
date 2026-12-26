-- Two more kinds of comment: the AI got something wrong, and something helps. The part of the app and its version go in "details".
alter table private.reports drop constraint reports_kind_check;
alter table private.reports add constraint reports_kind_check check (kind in ('fallo','lio','falta','lento','aspecto','idea','ia','bien'));
