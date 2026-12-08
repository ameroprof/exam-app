# مخطط قاعدة البيانات

Google Sheet واحد يحتوي الأوراق التالية:

## Students

| العمود | النوع | الوصف |
|---|---|---|
| student_id | نص | معرف وحيد داخل النظام، وليس رقم الطالب نفسه |
| student_number | نص | الرقم الرسمي للطالب، 7-8 خانات |
| full_name | نص | الاسم كما هو في ملف Excel |
| grade | نص | الثامن |
| section | نص | أ أو ب |
| pin_hash | نص | بصمة PIN مشفرة سريريا فقط |
| active | منطقي | سماح الدخول |
| created_at | تاريخ ووقت | تاريخ الإضافة |

الطلاب لا يستخدمون الاسم كمفتاح أساسي.

## Classes

| العمود | النوع | الوصف |
|---|---|---|
| class_id | نص | معرف الشعبة |
| grade | نص | الصف |
| section | نص | أ أو ب |
| teacher_name | نص | عامر كراجه |
| active | منطقي | الشعبة نشطة |

## Exams

| العمود | النوع | الوصف |
|---|---|---|
| exam_id | نص | معرف الامتحان |
| title | نص | عنوان الامتحان |
| subject | نص | المبحث |
| grade | نص | الصف |
| total_marks | رقم | 40 |
| duration_minutes | رقم | 40 |
| model_count | رقم | 5 |
| status | نص | draft، open، closed، published |
| starts_at | تاريخ ووقت | بدء الامتحان |
| ends_at | تاريخ ووقت | نهاية الامتحان |

## Questions

| العمود | النوع | الوصف |
|---|---|---|
| question_id | نص | معرف السؤال |
| exam_id | نص | علاقة مع Exams |
| model_id | نص | معرف النموذج |
| position | رقم | ترتيب السؤال |
| type | نص | mc، tf، complete، analysis، short، practical |
| stem | نص | نص السؤال |
| options_json | نص JSON | خيارات الاختيار |
| correct_answer_json | نص JSON | الإجابة، غير ظاهر للطالب |
| marks | رقم | درجة السؤال |
| reference | نص | الصفحة أو الموضع المرجعي |
| learning_outcome | نص | ناتج التعلم |

## ExamModels

| العمود | النوع | الوصف |
|---|---|---|
| model_id | نص | معرف النموذج |
| exam_id | نص | علاقة مع Exams |
| model_name | نص | النموذج أ إلى هـ |
| question_ids_json | نص JSON | ترتيب الأسئلة |
| active | منطقي | صالح للاستخدام |

## Attempts

| العمود | النوع | الوصف |
|---|---|---|
| attempt_id | نص | معرف فريد |
| student_id | نص | علاقة مع Students |
| exam_id | نص | علاقة مع Exams |
| model_id | نص | النموذج المخصص |
| status | نص | active، submitted، expired |
| started_at | تاريخ ووقت | وقت البدء |
| submitted_at | تاريخ ووقت | وقت التسليم |
| last_save_at | تاريخ ووقت | آخر حفظ مؤكد |
| expires_at | تاريخ ووقت | انتهاء المؤقت |
| raw_score | رقم | التصحيح الآلي الأولي |
| final_score | رقم | العلامة النهائية |
| published | منطقي | اعتماد ونشر النتيجة |

## Answers

| العمود | النوع | الوصف |
|---|---|---|
| answer_id | نص | معرف الإجابة |
| attempt_id | نص | علاقة مع Attempts |
| question_id | نص | علاقة مع Questions |
| answer_json | نص JSON | إجابة الطالب |
| saved_at | تاريخ ووقت | وقت آخر تأكيد من الخادم |
| auto_score | رقم | درجة التصحيح الآلي الأولي |
| manual_score | رقم/فارغ | تعديل المعلم |
| review_status | نص | pending، reviewed |

## PracticalResults

| العمود | النوع | الوصف |
|---|---|---|
| practical_id | نص | معرف النتيجة العملية |
| attempt_id | نص | علاقة مع Attempts |
| question_id | نص | علاقة مع Questions |
| project_url | نص | رابط المشروع أو ملفه |
| project_json_url | نص | رابط SB3 أو JSON المشروع |
| test_summary_json | نص JSON | نتائج اختبارات السلوك |
| automated_score | رقم | الدرجة الآلية الآمنة |
| manual_score | رقم/فارغ | مراجعة المعلم |
| review_reason | نص | سبب التعديل |

## AuditLog

| العمود | النوع | الوصف |
|---|---|---|
| event_id | نص | معرف الحدث |
| timestamp | تاريخ ووقت | وقت الحدث |
| actor_type | نص | student، teacher، system |
| actor_id | نص | هوية الفاعل |
| action | نص | login، start_attempt، save_answer، submit، score_override، publish |
| attempt_id | نص | المحاولة إن وجدت |
| details_json | نص JSON | بيانات الحدث غير الحساسة |
| ip_hash | نص | بصمة آمنة عنوان الشبكة |

## Settings

| العمود | النوع | الوصف |
|---|---|---|
| key | نص | اسم الإعداد |
| value | نص | القيمة |
| updated_at | تاريخ ووقت | آخر تعديل |

يعتمد Apps Script على المعاملات المنطقية وتكرار طلبات الحفظ لتقليل الكتابات، ويمنع إنشاء محاولة جديدة إذا كانت هناك محاولة نشطة أو مسلمة مسبقاً.
