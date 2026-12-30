import React, {useState} from 'react';
import {AlertCircle, CheckCircle2, Clock, MessageSquareText, PackagePlus, Phone} from 'lucide-react';
import {usePharmacy} from '../../context/PharmacyContext';
import {MedicineRequest, ProductInquiry} from '../../types/pharmacy';
import {formatDate} from '../../utils/format';

export function AdminInquiries() {
  const {locale, inquiries, requests, updateInquiryStatus, updateRequestStatus} = usePharmacy();
  const isRtl = locale === 'ar';

  const [tab, setTab] = useState<'inquiries' | 'requests'>('inquiries');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const saveInquiry = (inq: ProductInquiry, status: ProductInquiry['status']) => {
    const note = noteDrafts[inq.id] !== undefined ? noteDrafts[inq.id] : inq.pharmacistNote || '';
    updateInquiryStatus(inq.id, status, note);
  };

  const INQ_TYPE_LABELS: Record<ProductInquiry['type'], string> = {
    question: 'استفسار عن منتج',
    availability: 'سؤال عن التوفر',
    request: 'طلب خاص',
  };

  return (
    <div className="fade-enter space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1E3140]">
          {isRtl ? 'الاستفسارات وطلبات التوفير' : 'Inquiries & Medicine Requests'}
        </h1>
        <p className="text-sm text-[#6C808F] mt-1">
          {isRtl
            ? 'سجل محلي في هذا المتصفح لاستفسارات العملاء وطلبات المنتجات غير المتوفرة.'
            : 'Local browser queue for customer product inquiries and unavailability requests.'}
        </p>
      </div>

      {/* Explicit pharmacist disclaimer */}
      <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FDF4E6] text-[#7D4B10] text-xs leading-relaxed">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          تنبيه مهني: لا يقوم النظام بإرسال ردود طبية تلقائية. الأسئلة الدوائية والصحية تتطلب مراجعة وإجابة مباشرة من صيدلي مؤهل عبر الهاتف أو واتساب أو في الصيدلية.
        </span>
      </div>

      <div className="inline-flex bg-white p-1 rounded-xl border border-[#DCE7EE]">
        <button
          type="button"
          onClick={() => setTab('inquiries')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'inquiries' ? 'bg-[#E5F1F6] text-[#1D6F8A]' : 'text-[#536878]'
          }`}
        >
          <MessageSquareText className="w-4 h-4" />
          <span>الاستفسارات ({inquiries.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('requests')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'requests' ? 'bg-[#E5F1F6] text-[#1D6F8A]' : 'text-[#536878]'
          }`}
        >
          <PackagePlus className="w-4 h-4" />
          <span>طلبات التوفير ({requests.length})</span>
        </button>
      </div>

      {tab === 'inquiries' ? (
        <div className="space-y-3">
          {inquiries.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#DCE7EE] p-10 text-center text-sm text-[#6C808F]">
              لا توجد استفسارات مسجلة حالياً.
            </div>
          ) : (
            inquiries.map((inq) => {
              const draft = noteDrafts[inq.id] !== undefined ? noteDrafts[inq.id] : inq.pharmacistNote || '';
              return (
                <div key={inq.id} className="bg-white rounded-2xl border border-[#DCE7EE] p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[#1E3140]">{inq.productName}</span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#EDF5F9] text-[#1D6F8A]">
                          {INQ_TYPE_LABELS[inq.type]}
                        </span>
                      </div>
                      <p className="text-xs text-[#6C808F] flex items-center gap-3 flex-wrap">
                        <span>{inq.customerName}</span>
                        <span dir="ltr" className="inline-flex items-center gap-1 tabular-nums">
                          <Phone className="w-3 h-3" />
                          {inq.phone}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDate(inq.createdAt, locale)}
                        </span>
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg whitespace-nowrap self-start ${
                        inq.status === 'new'
                          ? 'bg-[#FDF4E6] text-[#8C5B12]'
                          : inq.status === 'answered'
                          ? 'bg-[#E6F4EF] text-[#1E6652]'
                          : 'bg-[#EDF3F7] text-[#6C808F]'
                      }`}
                    >
                      {inq.status === 'new' ? 'جديد' : inq.status === 'answered' ? 'تمت المراجعة' : 'مغلق'}
                    </span>
                  </div>

                  <p className="text-sm text-[#354B5C] bg-[#F7FAFC] p-3 rounded-xl border border-[#EDF3F7] leading-relaxed">
                    {inq.question}
                  </p>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setNoteDrafts((prev) => ({...prev, [inq.id]: e.target.value}))}
                      placeholder="ملاحظة الصيدلي (تُحفظ محلياً في سجل الإدارة فقط)..."
                      className="flex-1 px-3 py-2 rounded-lg border border-[#DCE7EE] text-xs"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => saveInquiry(inq, 'answered')}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#E6F4EF] hover:bg-[#D5ECE4] text-[#1E6652] text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>حفظ وتمت المراجعة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => saveInquiry(inq, 'closed')}
                        className="px-3 py-2 rounded-lg bg-[#EDF3F7] hover:bg-[#DCE7EE] text-[#536878] text-xs font-medium"
                      >
                        إغلاق
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {requests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#DCE7EE] p-10 text-center text-sm text-[#6C808F]">
              لا توجد طلبات توفير منتجات حالياً.
            </div>
          ) : (
            requests.map((req: MedicineRequest) => (
              <div key={req.id} className="bg-white rounded-2xl border border-[#DCE7EE] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-[#1E3140]">{req.productName}</h3>
                    {req.brand && <span className="text-xs text-[#6C808F]">({req.brand})</span>}
                    {req.strengthOrSize && (
                      <span className="text-[11px] bg-[#EDF5F9] text-[#1D6F8A] px-2 py-0.5 rounded">
                        {req.strengthOrSize}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#6C808F]">
                    {req.customerName} · <span dir="ltr">{req.phone}</span> · {formatDate(req.createdAt, locale)}
                  </p>
                  {req.notes && <p className="text-xs text-[#536878]">{req.notes}</p>}
                </div>

                <select
                  value={req.status}
                  onChange={(e) => updateRequestStatus(req.id, e.target.value as MedicineRequest['status'])}
                  className="px-3 py-2 rounded-lg border border-[#DCE7EE] bg-[#F7FAFC] text-xs font-semibold text-[#1E3140] shrink-0"
                >
                  <option value="new">جديد</option>
                  <option value="reviewed">قيد المراجعة</option>
                  <option value="fulfilled">تم التوفير</option>
                </select>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
