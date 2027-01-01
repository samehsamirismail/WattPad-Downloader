-- Publishing. Readers see a copy of the chapters, so edits stay private until the writer publishes again.

alter table app.stories add column published_at timestamptz;
-- Only the person who wrote a story may publish it. Permission to convert is not permission to publish.
alter table app.stories add constraint published_by_author check (published_at is null or rights_choice is not distinct from 'author');
create index stories_published on app.stories (published_at desc, id desc) where published_at is not null;
grant update (published_at) on app.stories to app_api;

create table app.published_chapters (
  id uuid primary key, -- the ID of the chapter it was copied from, so its address stays the same
  story_id uuid not null,
  owner_id uuid not null,
  position int not null,
  title text not null,
  html text not null,
  word_count int not null,
  version int not null,
  foreign key (story_id, owner_id) references app.stories (id, owner_id) on delete cascade,
  unique (story_id, position)
);
alter table app.published_chapters enable row level security;
create policy own_published on app.published_chapters to app_api
  using (owner_id = (select app.uid())) with check (owner_id = (select app.uid()));
grant select, insert, delete on app.published_chapters to app_api;

-- What anyone may read. The policies above still show each user only their own rows, and these views are the one
-- way around them. They run as their owner on purpose, name no account, and leave out blocked stories and
-- suspended or closed accounts.
create view app.public_stories with (security_barrier = true) as
  select s.id, s.title, s.author_name, s.language, s.description, s.cover_path, s.published_at
  from app.stories s join app.profiles p on p.user_id = s.owner_id
  where s.published_at is not null and s.blocked_at is null and p.status = 'active';
create view app.public_chapters with (security_barrier = true) as
  select c.id, c.story_id, c.position, c.title, c.html, c.word_count
  from app.published_chapters c join app.public_stories s on s.id = c.story_id;
grant select on app.public_stories, app.public_chapters to app_api;
