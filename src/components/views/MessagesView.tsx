import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  ImagePlus,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type { MessageThread } from '../../types/marketplace';
import { formatToman, toPersianDigits } from '../../utils/format';
import { compressImageToDataUrl } from '../../utils/image';
import { ListingMedia } from '../ui/ListingMedia';

interface MessagesViewProps {
  threads: MessageThread[];
  activeThreadId: string;
  onSelectThread: (id: string) => void;
  onSendMessage: (threadId: string, payload: { text?: string; imageUrl?: string; isRentalShortcut?: boolean }) => void;
  onOpenListing: (listingId: string) => void;
  authUser?: { id?: string; fullName: string } | null;
  compactMobile?: boolean;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  threads,
  activeThreadId,
  onSelectThread,
  onSendMessage,
  onOpenListing,
  authUser = null,
  compactMobile = false,
}) => {
  const [draftText, setDraftText] = useState('');
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? threads[0];

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftText.trim() || !activeThread) return;
    setUploadError('');
    onSendMessage(activeThread.id, { text: draftText.trim() });
    setDraftText('');
  };

  const handleImagePick = async (files: FileList | null) => {
    if (!files || !files[0] || !activeThread) return;
    setUploadError('');
    try {
      const dataUrl = await compressImageToDataUrl(files[0], 800, 0.76);
      onSendMessage(activeThread.id, { imageUrl: dataUrl });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'ارسال تصویر انجام نشد.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  if (!activeThread) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center text-sm text-slate-500">
        هنوز گفتگویی شروع نشده است.
      </div>
    );
  }

  return (
    <div className={`max-w-7xl mx-auto ${compactMobile ? 'px-2 py-2 pb-16' : 'px-4 sm:px-6 lg:px-8 py-6 pb-20'}`}>
      {!authUser && (
        <div className="mb-3 text-xs text-amber-700 dark:text-amber-400">
          برای ذخیره دائمی پیام‌ها و دریافت اعلان پاسخ، وارد حساب کاربری خود شوید.
        </div>
      )}
      {uploadError && (
        <div className="mb-3 text-xs text-rose-600 dark:text-rose-400">{uploadError}</div>
      )}

      <div
        className={`rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] overflow-hidden grid grid-cols-1 ${
          compactMobile ? 'h-[560px]' : 'md:grid-cols-12 h-[640px]'
        }`}
      >
        {/* Thread list */}
        <aside
          className={`${
            compactMobile
              ? mobileShowChat
                ? 'hidden'
                : 'flex'
              : mobileShowChat
              ? 'hidden md:flex md:col-span-4'
              : 'flex md:col-span-4'
          } flex-col border-l border-[#E2E8F0] dark:border-[#1E293B] overflow-hidden`}
        >
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 font-bold text-sm">
            گفتگوها ({toPersianDigits(threads.length)})
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {threads.map((thread) => {
              const selected = thread.id === activeThread.id;
              const lastMsg = thread.messages[thread.messages.length - 1];
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => {
                    onSelectThread(thread.id);
                    setMobileShowChat(true);
                  }}
                  className={`w-full p-4 flex items-start gap-3 text-right transition-colors cursor-pointer ${
                    selected
                      ? 'bg-teal-50/70 dark:bg-teal-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="relative w-11 h-11 rounded-full bg-[#111827] dark:bg-slate-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {thread.otherInitials}
                    {thread.otherOnline && (
                      <span
                        className="absolute bottom-0 left-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#111827]"
                        title="آنلاین"
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm inline-flex items-center gap-1 truncate">
                        {thread.otherName}
                        {thread.otherVerified && (
                          <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
                        )}
                      </span>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {thread.lastMessageAt}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#0F766E] dark:text-[#2DD4BF] truncate mt-0.5">
                      {thread.listingTitle}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {lastMsg?.text || (lastMsg?.imageUrl ? 'تصویر ارسال شد' : 'گفتگوی جدید')}
                      </p>
                      {thread.unreadCount > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#0F766E] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                          {toPersianDigits(thread.unreadCount)}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Chat Conversation */}
        <section
          className={`${
            compactMobile
              ? mobileShowChat
                ? 'flex'
                : 'hidden'
              : mobileShowChat
              ? 'flex md:col-span-8'
              : 'hidden md:flex md:col-span-8'
          } flex-col overflow-hidden`}
        >
          {/* Chat Header */}
          <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileShowChat(false)}
                className={`${compactMobile ? 'inline-flex' : 'md:hidden inline-flex'} p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer`}
                aria-label="بازگشت به لیست"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
              <div className="w-9 h-9 rounded-full bg-[#111827] dark:bg-slate-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {activeThread.otherInitials}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm inline-flex items-center gap-1">
                  <span className="truncate">{activeThread.otherName}</span>
                  {activeThread.otherVerified && (
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  {activeThread.otherOnline ? 'آنلاین' : 'آفلاین'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenListing(activeThread.listingId)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              مشاهده آگهی
            </button>
          </div>

          {/* Linked Product Banner */}
          <div
            onClick={() => onOpenListing(activeThread.listingId)}
            className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0">
                <ListingMedia
                  src={activeThread.listingImage}
                  alt={activeThread.listingTitle}
                  artType={activeThread.listingArtType}
                  className="w-full h-full"
                />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{activeThread.listingTitle}</div>
                <div className="text-[11px] text-[#0F766E] dark:text-[#2DD4BF] font-semibold tabular-nums mt-0.5">
                  {formatToman(activeThread.listingPriceDaily)} / روز
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSendMessage(activeThread.id, {
                  text: 'درخواست اجاره سریع برای این کالا ثبت شد. لطفاً بازه زمانی مدنظر را تایید بفرمایید.',
                  isRentalShortcut: true,
                });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>درخواست اجاره</span>
            </button>
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAFC] dark:bg-[#0B1120]">
            {activeThread.messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.sender === 'me' ? 'justify-start' : 'justify-end'}`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    msg.isRentalShortcut
                      ? 'bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-teal-950 dark:text-teal-100'
                      : msg.sender === 'me'
                      ? 'bg-[#0F766E] text-white rounded-br-sm'
                      : 'bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-slate-700 text-[#111827] dark:text-slate-100 rounded-bl-sm'
                  }`}
                >
                  {msg.imageUrl && (
                    <img
                      src={msg.imageUrl}
                      alt="تصویر پیوست"
                      className="rounded-xl max-h-52 object-cover mb-2"
                    />
                  )}
                  {msg.text && <p>{msg.text}</p>}
                  <div
                    className={`text-[10px] mt-1 tabular-nums ${
                      msg.sender === 'me' && !msg.isRentalShortcut
                        ? 'text-teal-100'
                        : 'text-slate-400'
                    }`}
                  >
                    {msg.timestamp}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSend}
            className="p-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center gap-2"
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleImagePick(e.target.files)}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-10 h-10 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-center text-slate-500 hover:text-[#0F766E] shrink-0 cursor-pointer"
              aria-label="ارسال تصویر"
            >
              <ImagePlus className="w-5 h-5" />
            </button>
            <input
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="پیام خود را بنویسید..."
              className="flex-1 h-10 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm outline-none"
            />
            <button
              type="submit"
              className="w-10 h-10 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="ارسال پیام"
            >
              <Send className="w-4 h-4 rotate-180" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
