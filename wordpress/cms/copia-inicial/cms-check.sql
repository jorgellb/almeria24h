select 'postmeta escapadas www', count(*) from TCJR0_postmeta where instr(meta_value, 'https:\\/\\/www.actualidadalmanzora.es\\/wp-content')>0;
select 'postmeta escapadas cms', count(*) from TCJR0_postmeta where instr(meta_value, 'https:\\/\\/cms.actualidadalmanzora.es\\/wp-content')>0;
select 'postmeta normales www', count(*) from TCJR0_postmeta where instr(meta_value, 'https://www.actualidadalmanzora.es/wp-content')>0;
select 'posts www wp-content', count(*) from TCJR0_posts where instr(post_content, 'www.actualidadalmanzora.es/wp-content')>0;
select 'posts cms wp-content', count(*) from TCJR0_posts where instr(post_content, 'cms.actualidadalmanzora.es/wp-content')>0;
select 'options www wp-content', count(*) from TCJR0_options where instr(option_value, 'www.actualidadalmanzora.es/wp-content')>0 or instr(option_value, 'www.actualidadalmanzora.es\\/wp-content')>0;
