"""Package the project's images/audio and import them via psql without copying DB secrets."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import zipfile

MIME = {'.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
        '.png': 'image/png', '.mp3': 'audio/mpeg', '.wav': 'audio/wav'}
CATEGORIES = {'course': 'COURSE', 'certification': 'ACHIEVEMENT', 'hoc-vien': 'ACHIEVEMENT',
              'tin-tuc': 'NEWS', 'test1': 'TEST_IMAGE'}
SITE = {
    '/images/home/ets-2026.png': 'home-test',
    '/images/tests/listening-part-1-intro.png': 'part1-image',
    '/audio/tests/listening-part-1-directions.mp3': 'part1-audio',
    **{f'/vocabulary/art/{key}.webp': key for key in ('flower-shelf','flower-bed','sunflower','seedling')},
}
COURSES = {'FD-TOEIC': 'foundation-toeic', 'BG-TOEIC': 'beginners-toeic',
           'CB-TOEIC': 'camp-bomb-toeic', 'SUB-TOEIC': 'submarine-toeic'}
TEST_ROOT = '/media/toeic/ets-2026-test-01/'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def pack(archive):
    root = Path(__file__).resolve().parents[2]
    public = root / 'frontend/apps/client-web/public'
    records = {}
    with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=2) as bundle:
        def include(path, category, alias=None):
            data = path.read_bytes()
            sha = digest(data)
            if sha not in records:
                mime = MIME[path.suffix.lower()]
                category = 'TEST_AUDIO' if mime.startswith('audio/') else category
                records[sha] = dict(name=path.name, category=category, mime=mime, urls=[], slot='')
                bundle.writestr(sha, data)
            if alias:
                records[sha]['urls'].append(alias)
                if alias in SITE:
                    records[sha]['slot'] = SITE[alias]

        for path in sorted((root / 'picture').rglob('*')):
            if path.is_file() and path.suffix.lower() in MIME:
                kind = path.relative_to(root / 'picture').parts[0].lower()
                include(path, CATEGORIES.get(kind, 'GENERAL'))
        print('Distinct picture media:', len(records))
        for path in sorted(public.rglob('*')):
            if not path.is_file() or path.suffix.lower() not in MIME:
                continue
            alias = '/' + path.relative_to(public).as_posix()
            if alias in SITE or alias.startswith(TEST_ROOT) or digest(path.read_bytes()) in records:
                include(path, 'GENERAL', alias)
        bundle.writestr('media.json', json.dumps(records, ensure_ascii=False))
    print('Distinct assets including UI variants:', len(records))


def sql_value(value):
    return "'" + value.replace("'", "''") + "'"


def apply(archive, db, actor, commit):
    # psql runs as the DB owner. Passwords, if required, are provided via normal libpq configuration.
    with zipfile.ZipFile(archive) as bundle:
        records = json.loads(bundle.read('media.json'))
        slots = [item['slot'] for item in records.values() if item['slot']]
        if sorted(slots) != sorted(SITE.values()):
            raise ValueError('Missing or duplicate site media keys')
        sql = [
            "BEGIN; SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='90s';",
            "SET LOCAL standard_conforming_strings=on;",
            "CREATE TEMP TABLE incoming (sha text primary key, filename text, category text, mime text,"
            " slot text, aliases jsonb, bytes bytea, url text) ON COMMIT DROP;",
            "COPY incoming(sha,filename,category,mime,slot,aliases,bytes) FROM STDIN WITH (FORMAT csv, DELIMITER E'\\t');"
        ]
        def field(s):
            return '"' + s.replace('"','""') + '"'
        # Stream COPY rows to an anonymous file, keeping only one attachment in memory.
        stream = tempfile.TemporaryFile()
        stream.write(('\n'.join(sql)+'\n').encode('utf8'))
        sql.clear()
        for sha, item in records.items():
            data = bundle.read(sha)
            if digest(data) != sha or item['mime'] not in MIME.values() or not data:
                raise ValueError('Invalid media entry')
            fields = [sha,item['name'],item['category'],item['mime'],item['slot'],json.dumps(item['urls'])]
            stream.write(('\t'.join(map(field, fields)) + '\t\\x' + data.hex() + '\n').encode('utf8'))
        sql.extend([r'\.', "SELECT pg_advisory_xact_lock(hashtext('english-center:import-media'));",
                    "CREATE TEMP TABLE operator ON COMMIT DROP AS SELECT u.id FROM user_accounts u "
                    "JOIN user_role_assignments a ON a.user_id=u.id JOIN roles r ON r.id=a.role_id "
                    "WHERE r.code='ADMIN' AND u.status='ACTIVE' AND u.account_type='STAFF' AND u.username="+sql_value(actor)+";"])
        sql.append("""
DO $$ BEGIN
 IF (SELECT count(*) FROM operator) <> 1 THEN RAISE EXCEPTION 'Expected an active admin'; END IF;
END $$;
INSERT INTO media_assets(id,uploaded_by_user_id,category,original_filename,mime_type,file_size_bytes,
                         storage_key,public_url,content_bytes,content_sha256)
SELECT uid,operator.id,category,filename,mime,octet_length(bytes),
       CASE WHEN slot='' THEN 'db/import/'||sha ELSE 'site/'||slot||'/'||sha END,
       '/api/v1/public/media/'||uid,bytes,sha
FROM (SELECT i.*,gen_random_uuid() uid FROM incoming i WHERE NOT EXISTS
 (SELECT 1 FROM media_assets m WHERE m.content_sha256=i.sha AND m.content_bytes=i.bytes)) new_media
CROSS JOIN operator;
UPDATE incoming i SET url=(SELECT public_url FROM media_assets m WHERE m.content_sha256=i.sha AND m.content_bytes=i.bytes
  AND m.public_url='/api/v1/public/media/'||m.id ORDER BY (m.category=i.category) DESC,m.created_at,m.id LIMIT 1);
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM incoming WHERE url IS NULL) THEN RAISE EXCEPTION 'Unresolved binary'; END IF;
END $$;
CREATE TEMP TABLE links ON COMMIT DROP AS SELECT jsonb_array_elements_text(aliases) path,url FROM incoming;
CREATE UNIQUE INDEX ON links(path);
""")
        for code, slug in COURSES.items():
            path = '/images/courses/' + slug + '.png'
            urls = [origin+path for origin in ('','http://127.0.0.1:5173','http://localhost:5173',
                                                'https://englishcenter.click','https://www.englishcenter.click')]
            sql.append(f"""
DO $$ DECLARE src text; dest text; before_row courses%ROWTYPE; updated_details jsonb;
BEGIN
 SELECT url INTO STRICT dest FROM links WHERE path='{path}';
 SELECT * INTO before_row FROM courses WHERE code='{code}' FOR UPDATE;
 IF FOUND THEN
  updated_details:=before_row.details;
  FOREACH src IN ARRAY ARRAY[{','.join(map(sql_value,urls))}] LOOP
   updated_details:=replace(updated_details::text,to_jsonb(src)::text,to_jsonb(dest)::text)::jsonb;
  END LOOP;
  UPDATE courses SET thumbnail_url=CASE WHEN thumbnail_url IN ({','.join(map(sql_value,urls))}) THEN dest ELSE thumbnail_url END,
    details=updated_details,version=version+1 WHERE id=before_row.id
    AND (thumbnail_url IN ({','.join(map(sql_value,urls))}) OR details IS DISTINCT FROM updated_details);
 END IF;
END $$;""")
        # Preserve the exact audio and images of each version, including past attempts.
        for table, cols in [('toeic_tests', ['thumbnail_url','sample_check_audio_url']),
                            ('toeic_question_groups',['audio_url','image_url']),
                            ('toeic_questions',['audio_url','image_url']),
                            ('toeic_question_options',['image_url']),
                            ('toeic_attempt_audio_states',['audio_url']),
                            ('news_posts',['thumbnail_url']), ('student_achievements',['certificate_image_url'])]:
            for col in cols:
                sql.append(f"UPDATE {table} t SET {col}=l.url FROM links l WHERE t.{col}=l.path;")
        sql.append("""
UPDATE news_posts SET thumbnail_url=(SELECT url FROM links WHERE path='/images/news/chuan-toeic-ha-noi.png')
WHERE thumbnail_url='' AND title LIKE 'Chuẩn đầu ra TOEIC:%' AND status='published'
 AND EXISTS (SELECT 1 FROM links WHERE path='/images/news/chuan-toeic-ha-noi.png');
SELECT 'assets',count(*),count(distinct url) FROM incoming;
SELECT 'site slots',count(*) FROM incoming WHERE slot<>'';
SELECT 'courses',code,thumbnail_url LIKE '/api/v1/public/media/%' FROM courses WHERE status='ACTIVE';
""")
        sql.append('COMMIT;' if commit else 'ROLLBACK;')
        stream.write(('\n'.join(sql)+'\n').encode('utf8'))
        stream.seek(0)
        with stream:
            subprocess.run(['psql','-X','-A','-t','-v','ON_ERROR_STOP=1','-d',db],
                           stdin=stream, check=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('mode',choices=['pack','import'])
    p.add_argument('archive',type=Path)
    p.add_argument('--db')
    p.add_argument('--actor')
    p.add_argument('--commit',action='store_true')
    opt = p.parse_args()
    if opt.mode=='pack':
        pack(opt.archive)
    elif opt.db and opt.actor:
        apply(opt.archive, opt.db, opt.actor, opt.commit)
    else:
        p.error('import requires --db and --actor')
