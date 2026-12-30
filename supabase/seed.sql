-- LOCAL ONLY. Hosted projects set these passwords by hand (see SETUP.md), so they never enter git.
alter role app_api password 'local-only';
alter role app_worker password 'local-only';
