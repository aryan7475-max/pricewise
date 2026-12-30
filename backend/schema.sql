create table if not exists users(id serial primary key,login text unique not null,password_hash text not null,created_at timestamptz default now());
create table if not exists sessions(token_hash text primary key,user_id int not null references users on delete cascade,expires_at timestamptz not null);
create table if not exists searches(id serial primary key,user_id int not null references users on delete cascade,term text not null,created_at timestamptz default now());
create table if not exists products(id int primary key,name text,brand text,model text,category text,barcode text unique);
create table if not exists listings(id int primary key,product_id int not null references products,store text,price int check(price>=0),delivery int check(delivery>=0),discount int check(discount>=0),discount_verified bool,in_stock bool,seller text,rating numeric,warranty text,returns text,updated_at timestamptz default now());
insert into products values(1,'Wave X200 headphones','Soundly','X200','Electronics','8900000000011'),(2,'Stride running shoe, UK 8','Kora','ST-8','Shoes','8900000000028'),(3,'Brew 1.5 L kettle','Homi','BR15','Home','8900000000035') on conflict do nothing;
insert into listings values
(1,1,'Demo Store A',2499,99,200,true,true,'Sample Seller 1',4.4,'1 year','7 days'),
(2,1,'Demo Store B',2299,149,300,false,true,'Sample Seller 2',4.1,'6 months','7 days'),
(3,2,'Demo Store A',1899,0,0,false,true,'Sample Seller 1',4.4,'3 months','14 days'),
(4,2,'Demo Store C',1749,199,100,true,true,'Sample Seller 3',3.9,'None stated','No returns'),
(5,3,'Demo Store B',999,79,100,true,true,'Sample Seller 2',4.1,'2 years','7 days'),
(6,3,'Demo Store C',899,0,0,false,false,'Sample Seller 3',3.9,'1 year','No returns') on conflict do nothing;
create table if not exists codes(email text primary key,code_hash text not null,expires_at timestamptz not null,tries int not null default 0,sent_at timestamptz not null default now());
create table if not exists saved(user_id int references users on delete cascade,product_id int references products,primary key(user_id,product_id));
create table if not exists price_history(listing_id int references listings on delete cascade,price int not null,seen_at timestamptz default now());
insert into price_history select id,price+300,now()-interval '20 days' from listings where not exists(select 1 from price_history);
alter table products add column if not exists specs jsonb not null default '{}',add column if not exists ingredient text,add column if not exists strength text,add column if not exists verification text;
create table if not exists views(user_id int references users on delete cascade,product_id int references products,at timestamptz default now(),primary key(user_id,product_id));
create table if not exists messages(id serial primary key,user_id int references users on delete cascade,role text,text text);
create table if not exists sync_jobs(id serial primary key,ok bool,detail text,ran_at timestamptz default now());
create unique index if not exists listing_store on listings(product_id,store);
create sequence if not exists listing_ids start 1000;
update products p set barcode=v.b from (values(1,'8900000000012'),(2,'8900000000029'),(3,'8900000000036')) v(id,b) where p.id=v.id;
insert into products(id,name,brand,model,category,barcode,ingredient,strength,verification) values
(4,'Pulse 500 headphones','Auro','P500','Electronics','8900000000043',null,null,null),
(5,'Demo Relief tablets, 10','SampleCare','SC500','Medicine','8900000000050','Paracetamol','500 mg','Not verified. Source: built-in sample data'),
(6,'Demo Relief Forte tablets, 10','SampleCare','SC650','Medicine','8900000000067','Paracetamol','650 mg','Not verified. Source: built-in sample data') on conflict do nothing;
update products set specs='{"Bluetooth":"5.3","Battery":"30 h","Noise cancelling":"Yes"}' where id=1;
update products set specs='{"Bluetooth":"5.3","Battery":"40 h","Noise cancelling":"No"}' where id=4;
insert into listings values
(7,4,'Demo Store A',1999,99,0,false,true,'Sample Seller 1',4.4,'1 year','7 days'),
(8,5,'Demo Store B',30,40,0,false,true,'Sample Seller 2',4.1,'Not applicable','No returns'),
(9,6,'Demo Store C',35,40,0,false,true,'Sample Seller 3',3.9,'Not applicable','No returns') on conflict do nothing;

alter table listings add column if not exists badge text;
create table if not exists security_events(id serial primary key,type text not null,ip text,who text,at timestamptz default now());
create index if not exists security_events_who on security_events(who,type,at);
alter table users add column if not exists disabled bool not null default false;
create table if not exists admin_sessions(token_hash text primary key,expires_at timestamptz not null);
create table if not exists admin_steps(step bigint primary key);
