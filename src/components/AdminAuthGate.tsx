import React, { useState } from 'react';
import { AlertTriangle, ArrowRight, Eye, EyeOff, Lock, ServerOff } from 'lucide-react';
import { usePharmacy } from '../context/PharmacyContext';
import { LogoMark } from './Shared';

export function AdminAuthGate({ children }: { children: React.ReactNode }) {
  const { locale, settings, adminAuth, loginAdmin, navigateCustomer } = usePharmacy();
  const isRtl = locale === 'ar';

  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (adminAuth.status === 'authenticated') {
    return <>{children}</>;
  }

  if (adminAuth.status === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7FAFC] p-6">
        <div className="flex flex-col items-center gap-3 text-[#536878]">
          <div className="w-8 h-8 rounded-full border-2 border-[#C3D5E0] border-t-[#1D6F8A] animate-spin" />
          <span className="text-sm font-medium">
            {isRtl ? 'جاري التحقق من جلسة الإدارة...' : 'Verifying admin session...'}
          </span>
        </div>
      </div>
    );
  }

  if (adminAuth.status === 'unavailable') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7FAFC] p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#DCE7EE] p-6 sm:p-8 shadow-sm space-y-5 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#FDF4E6] text-[#A66316] flex items-center justify-center mx-auto">
            <ServerOff className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-lg font-bold text-[#1E3140]">
              {isRtl ? 'الخادم المركزي غير متاح في هذه البيئة' : 'Central Admin API Unavailable'}
            </h1>
            <p className="text-xs text-[#536878] leading-relaxed">
              {isRtl
                ? 'لوحة الإدارة المركزية تتطلب تشغيل التطبيق عبر Cloudflare Worker للوصول إلى مسارات (/api/admin/*) المحمية. لن يتم تسجيل دخول وهمي أو حفظ تغييرات غير متزامنة.'
                : 'Central admin requires the Cloudflare Worker (/api/admin/*). Fake logins and unsynced saves are disabled.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigateCustomer('home')}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] text-white text-sm font-semibold btn-press"
          >
            <ArrowRight className={`w-4 h-4 ${isRtl ? '' : 'rotate-180'}`} />
            <span>{isRtl ? 'العودة إلى المتجر' : 'Back to Storefront'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (adminAuth.status === 'unconfigured') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7FAFC] p-4">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-[#DCE7EE] p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#FDF4E6] text-[#A66316] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#1E3140]">
                {isRtl ? 'يلزم إعداد أسرار الإدارة على Cloudflare Worker' : 'Cloudflare Worker Secrets Required'}
              </h1>
              <p className="text-xs text-[#6C808F]">
                {isRtl ? 'تم إيقاف تسجيل الدخول مؤقتاً لحماية لوحة التحكم.' : 'Admin login is disabled until server secrets are configured.'}
              </p>
            </div>
          </div>

          <div className="bg-[#F7FAFC] rounded-xl border border-[#DCE7EE] p-4 text-xs text-[#354B5C] space-y-2 leading-relaxed">
            <p className="font-semibold text-[#1E3140]">
              {isRtl ? 'أضف الأسرار المشفرة التالية في إعدادات Cloudflare Worker:' : 'Add these encrypted secrets to your Cloudflare Worker:'}
            </p>
            <ul className="list-disc list-inside space-y-1 font-mono text-[11px] text-[#1D6F8A]" dir="ltr">
              <li>ADMIN_SECRET (12+ chars)</li>
              <li>SESSION_SECRET (32+ chars)</li>
            </ul>
            <p className="text-[11px] text-[#6C808F]">
              {isRtl
                ? 'لا تضع أي مفتاح سري داخل ملفات الواجهة الأمامية أو مستودع GitHub.'
                : 'Never store any secret inside frontend files or GitHub.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigateCustomer('home')}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#C3D5E0] bg-[#F7FAFC] hover:bg-[#EDF5F9] text-[#1E3140] text-sm font-semibold btn-press"
          >
            <ArrowRight className={`w-4 h-4 ${isRtl ? '' : 'rotate-180'}`} />
            <span>{isRtl ? 'العودة إلى المتجر' : 'Back to Storefront'}</span>
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) {
      setError(isRtl ? 'يرجى إدخال رمز الدخول.' : 'Please enter the admin passcode.');
      return;
    }
    setSubmitting(true);
    setError('');
    const result = await loginAdmin(passcode);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.message || (isRtl ? 'تعذّر تسجيل الدخول.' : 'Sign-in failed.'));
    } else {
      setPasscode('');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F7FAFC] p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-[#DCE7EE] p-6 sm:p-8 shadow-sm space-y-6">
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <LogoMark className="w-12 h-12" logoUrl={settings.logoUrl} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#1E3140]">
              {isRtl ? 'تسجيل دخول إدارة البسمة' : 'Albasma Admin Sign In'}
            </h1>
            <p className="text-xs text-[#6C808F] mt-1">
              {isRtl
                ? 'التحقق يتم على الخادم عبر جلسة مشفّرة (HttpOnly Cookie).'
                : 'Verified server-side with an HttpOnly signed session cookie.'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-[#FBEFF1] text-[#9E424F] text-xs font-medium">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#354B5C] mb-1.5">
              {isRtl ? 'رمز دخول المشرف' : 'Admin Passcode'}
            </label>
            <div className="relative">
              <input
                type={showPasscode ? 'text' : 'password'}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                autoComplete="current-password"
                dir="ltr"
                placeholder="••••••••••••"
                className="w-full px-3.5 py-2.5 pe-10 rounded-xl border border-[#DCE7EE] bg-[#F7FAFC] text-sm focus:border-[#1D6F8A] focus:bg-white focus:outline-none"
                disabled={submitting}
              />
              <button
                type="button"
                onClick={() => setShowPasscode((prev) => !prev)}
                className="absolute inset-y-0 end-0 px-3 flex items-center text-[#6C808F] hover:text-[#1E3140]"
                aria-label={showPasscode ? 'إخفاء الرمز' : 'إظهار الرمز'}
              >
                {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#1D6F8A] hover:bg-[#175A70] disabled:opacity-60 text-white text-sm font-semibold btn-press"
          >
            <Lock className="w-4 h-4" />
            <span>
              {submitting
                ? isRtl
                  ? 'جاري التحقق...'
                  : 'Signing in...'
                : isRtl
                ? 'دخول إلى لوحة الإدارة'
                : 'Sign In to Admin'}
            </span>
          </button>
        </form>

        <button
          type="button"
          onClick={() => navigateCustomer('home')}
          className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-medium text-[#536878] hover:bg-[#EDF5F9]"
        >
          <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? '' : 'rotate-180'}`} />
          <span>{isRtl ? 'العودة إلى المتجر' : 'Back to Storefront'}</span>
        </button>
      </div>
    </div>
  );
}
