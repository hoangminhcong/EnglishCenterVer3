-- Dữ liệu minh họa riêng cho DB có lộ trình FD → BG → CB → SUB.
-- Chạy sau migration 019 bằng psql -v ON_ERROR_STOP=1. Mã lớp ngăn chạy trùng.
BEGIN;
SET LOCAL TIME ZONE 'Asia/Ho_Chi_Minh';
SET LOCAL lock_timeout='4s';
DO $seed$
DECLARE
    codes text[] := ARRAY['F0HD','B0HD','C0HBT','S0HBT'];
    courses_list text[] := ARRAY['FD-TOEIC','BG-TOEIC','CB-TOEIC','SUB-TOEIC'];
    combos text[] := ARRAY['COMBO-FD-CB','COMBO-BG-CB','COMBO-CB-SUB'];
    names text[] := ARRAY['Nguyễn Minh An','Lê Hải Đăng','Trần Hoài Linh','Phạm Bảo Ngọc',
        'Đỗ Hồng Anh','Vũ Khánh Vy','Ngô Tuấn Tú','Bùi Quỳnh Chi','Hồ Thanh Hà','Đinh Minh Quân'];
    teacher uuid;
    branch uuid;
    course courses%ROWTYPE;
    first_day date;
    last_day date;
    lesson_count int;
    cls uuid;
    sid uuid;
    eid uuid;
    prior uuid;
    combo uuid;
    next_course uuid;
    queue_kind text;
    cohort_ids uuid[] := '{}';
    registration_ids uuid[] := '{}';
    score int;
    req uuid;
BEGIN
    SELECT id INTO STRICT teacher FROM employee_profiles WHERE employee_code='GV-TOEIC-01';
    FOR i IN 1..4 LOOP
        SELECT * INTO STRICT course FROM courses WHERE code=courses_list[i] AND sessions_count=24;
        SELECT id INTO STRICT branch FROM branches WHERE code=CASE WHEN i<=2 THEN 'CS1-HD' ELSE 'CS3-HBT' END;
        first_day := date '2026-04-06' + (i-1)*63;
        last_day := first_day + 53;
        IF last_day >= current_date THEN RAISE EXCEPTION 'Lớp chưa kết thúc'; END IF;
        IF EXISTS (SELECT FROM classes c JOIN class_sessions x ON x.class_id=c.id
                   JOIN schedule_slots s ON s.id=c.schedule_slot_id
                   WHERE c.teacher_id=teacher AND c.status<>'cancelled' AND x.session_status<>'cancelled'
                   AND x.session_date BETWEEN first_day AND last_day AND extract(isodow FROM x.session_date) IN (1,3,5)
                   AND s.start_time<'20:00' AND s.end_time>'18:00') THEN
            RAISE EXCEPTION 'Trùng lịch giảng viên';
        END IF;
        INSERT INTO classes(class_code,course_id,branch_id,schedule_slot_id,teacher_id,room_label,
                start_date,end_date,capacity,status,teaching_status,approval_status,recruitment_status,
                is_published_on_web,created_at)
        VALUES(codes[i],course.id,branch,'246-18',teacher,'P.201',first_day,last_day,18,
               'completed','COMPLETED','APPROVED','CLOSED',false,first_day-21)
        RETURNING id INTO cls;

        INSERT INTO class_sessions(class_id,syllabus_session_id,session_number,session_date,topic_title,
                                   content,activity_type,session_status,created_at)
        SELECT cls,l.id,n,first_day+(n-1)/3*7+(n-1)%3*2,
               CASE n WHEN 12 THEN 'Kiểm tra giữa kỳ' WHEN 24 THEN 'Kiểm tra cuối kỳ'
                    ELSE coalesce(nullif(l.title,''),course.name||' · Buổi '||n) END,
               coalesce(l.content,''),CASE n WHEN 12 THEN 'mid' WHEN 24 THEN 'final'
                    ELSE coalesce(l.activity_type,'class') END,'completed',first_day-14
        FROM generate_series(1,24) n LEFT JOIN course_syllabus_sessions l
             ON l.course_id=course.id AND l.session_number=n;
        SELECT count(*) INTO lesson_count FROM class_sessions WHERE class_id=cls AND session_date<=last_day;
        IF lesson_count<>24 THEN RAISE EXCEPTION 'Thiếu buổi học'; END IF;

        FOR j IN 1..10 LOOP
            prior := NULL;
            combo := NULL;
            next_course := NULL;
            req := NULL;
            queue_kind := CASE WHEN j BETWEEN 6 AND 8 THEN 'RETAKE' WHEN j=9 THEN 'RETURN'
                               WHEN i<4 AND j<=5 THEN 'CONTINUE' END;
            IF j<=3 OR (j<=5 AND i<4) THEN
                SELECT id INTO STRICT combo FROM course_combos
                WHERE code=combos[CASE WHEN j<=3 THEN 1 ELSE i END] AND status='ACTIVE';
            END IF;
            IF queue_kind='CONTINUE' THEN
                SELECT k.id INTO STRICT next_course FROM course_combo_items a
                JOIN course_combo_items b ON b.combo_id=a.combo_id AND b.step_order=a.step_order+1
                JOIN courses k ON k.id=b.course_id AND k.code=courses_list[i+1]
                WHERE a.combo_id=combo AND a.course_id=course.id;
            END IF;
            IF i>1 AND j<=3 THEN
                SELECT e.student_id,e.id INTO STRICT sid,prior FROM enrollments e
                JOIN classes c ON c.id=e.class_id
                WHERE e.student_id=cohort_ids[j] AND c.class_code=codes[i-1] AND c.end_date<first_day;
            ELSE
                INSERT INTO student_profiles(full_name,email,branch_id,learning_status,note,created_at)
                VALUES(CASE WHEN i=1 THEN names[j] ELSE
                    (ARRAY['Nguyễn','Trịnh','Dương','Lâm'])[i]||substr(names[j],strpos(names[j],' ')) END,
                       lower(codes[i])||'-'||j||'@example.test',
                       branch,CASE WHEN j<=3 OR queue_kind IS NULL THEN 'COMPLETED'
                                   ELSE 'WAITING_PLACEMENT' END,'Hồ sơ mô phỏng đào tạo 2026',first_day-10)
                RETURNING id INTO sid;
                cohort_ids := array_append(cohort_ids,sid);
            END IF;
            INSERT INTO enrollments(student_id,class_id,course_id,branch_id,kind,combo_id,
                    previous_enrollment_id,commitment_status,academic_status,registered_at,ended_at,note,created_at)
            VALUES(sid,cls,course.id,branch,
                   CASE WHEN combo IS NULL THEN 'SINGLE' ELSE 'COMBO' END,combo,prior,
                   CASE WHEN j=8 THEN 'LOST' ELSE 'VALID' END,
                   CASE WHEN j=9 THEN 'ON_HOLD' ELSE 'COMPLETED' END,first_day-5,
                   CASE WHEN j<>9 THEN last_day+time '20:00' END,'Ghi danh mô phỏng đào tạo 2026',first_day-5)
            RETURNING id INTO eid;
            registration_ids := array_append(registration_ids,eid);
            IF prior IS NOT NULL THEN
                UPDATE placement_queue SET status='RESOLVED',resolved_enrollment_id=eid
                WHERE enrollment_id=prior AND queue_type='CONTINUE' AND target_course_id=course.id
                      AND status='WAITING';
                IF NOT FOUND THEN RAISE EXCEPTION 'Thiếu lịch sử học tiếp'; END IF;
                UPDATE student_profiles SET branch_id=branch WHERE id=sid;
            END IF;

            INSERT INTO attendance_records(class_id,session_id,enrollment_id,student_id,status,
                                           recorded_by_teacher_id,created_at)
            SELECT cls,x.id,eid,sid,CASE WHEN j=8 AND x.session_number IN (2,4,6,8,10,14,16) THEN 'Unexcused'
                WHEN (x.session_number+j)%11=0 THEN 'Late' ELSE 'Present' END,teacher,x.session_date+time '18:15'
            FROM class_sessions x WHERE x.class_id=cls AND (j<>9 OR x.session_number<=12);

            FOR exam IN 1..(CASE WHEN j=9 THEN 1 ELSE 2 END) LOOP
                score := course.passing_score/2/5*5 + CASE WHEN j BETWEEN 6 AND 8 THEN -5*j ELSE 5*j END
                         - CASE WHEN exam=1 THEN 20 ELSE 0 END;
                INSERT INTO official_exam_grades(class_id,enrollment_id,student_id,category,
                        p1,p2,p3,p4,p5,p6,p7s,p7d,listening_score,reading_score,updated_by_teacher_id,created_at)
                VALUES(cls,eid,sid,CASE WHEN exam=1 THEN 'MID' ELSE 'FINAL' END,
                       2+score/110,5+score/28,6+score/17,4+score/20,5+score/21,2+score/36,4+score/21,3+score/24,
                       score,score,teacher,(CASE WHEN exam=1 THEN first_day+25 ELSE last_day END)+time '20:00');
            END LOOP;

            IF j=9 THEN
                INSERT INTO student_academic_requests(student_id,enrollment_id,current_class_id,
                        current_course_id,request_type,desired_branch_id,status,reason,created_at,reviewed_at)
                VALUES(sid,eid,cls,course.id,'HOLD',branch,'APPROVED','Bảo lưu giữa khóa',
                       first_day+26,first_day+27);
                INSERT INTO student_academic_requests(student_id,enrollment_id,current_class_id,
                        current_course_id,request_type,desired_branch_id,reason,created_at)
                VALUES(sid,eid,cls,course.id,'RETURN',branch,'Xin học lại sau bảo lưu',last_day+1)
                RETURNING id INTO req;
            END IF;
            IF queue_kind IS NOT NULL THEN
                INSERT INTO placement_queue(enrollment_id,student_id,source_request_id,queue_type,
                       target_course_id,desired_branch_id,commitment_status,created_at)
                VALUES(eid,sid,req,queue_kind,coalesce(next_course,course.id),branch,
                       CASE WHEN j=8 THEN 'LOST' ELSE 'VALID' END,last_day+1);
            END IF;
        END LOOP;
    END LOOP;
    IF (SELECT count(*) FROM enrollments WHERE id=ANY(registration_ids))<>40
       OR (SELECT count(*) FROM student_profiles WHERE id=ANY(cohort_ids))<>31
       OR (SELECT count(*) FROM placement_queue p
           WHERE p.enrollment_id=ANY(registration_ids) AND p.status='WAITING')<>22 THEN
        RAISE EXCEPTION 'Số lượng hồ sơ không đúng';
    END IF;
END
$seed$;
COMMIT;
