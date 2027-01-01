import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Send, Sparkles } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface AiRecommendation {
  facilityName: string;
  facilitySlug: string;
  city: string;
  resourceName: string;
  activityName: string;
  capacity: number;
  basePriceInr: number;
}

interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  recommendations?: AiRecommendation[];
}

interface PersonalRecommendation {
  facilityName: string;
  facilitySlug: string;
  categoryName: string;
  city: string;
  basePriceInr: number;
  reasons: string[];
}

const PRESETS = [
  'Find badminton or football courts in Hyderabad under ₹2000',
  'I want to play box cricket this Sunday with 10 friends under ₹1,500',
  'Suggest affordable F1 simulator or go-karting slots',
];

export function AiAssistantPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'PlayNexa Concierge',
      text: 'Describe your sport, locality, group size, or budget—and I will search verified bookable arenas for you.',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [personalRecs, setPersonalRecs] = useState<PersonalRecommendation[]>([]);

  useEffect(() => {
    apiRequest<{ recommendations: PersonalRecommendation[] }>('/api/ai/recommendations')
      .then((res) => setPersonalRecs(res.data?.recommendations || []))
      .catch(() => {});
  }, []);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, sender: 'You', text: trimmed }]);
    setInput('');
    setSending(true);

    try {
      const res = await apiRequest<{ mode: string; reply: string; recommendations?: AiRecommendation[] }>(
        '/api/ai/customer/chat',
        { method: 'POST', body: { message: trimmed } }
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: `PlayNexa Concierge · ${res.data.mode === 'gemini_ai' ? 'Gemini Grounded' : 'Verified Search'}`,
          text: res.data.reply,
          recommendations: res.data.recommendations || [],
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, sender: 'PlayNexa Concierge', text: err instanceof Error ? err.message : 'Unable to reach AI concierge.' },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-12 sm:px-10">
      <Badge tone="bronze"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Intelligent Venue Discovery</Badge>
      <h1 className="font-display mt-2 text-4xl font-medium text-[#222321]">PlayNexa AI Concierge</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.35fr_0.65fr] lg:items-start">
        <section className="flex min-h-[540px] flex-col justify-between rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-6">
          <div className="space-y-4 overflow-y-auto pr-1">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-2xl border p-4 ${
                  m.sender === 'You'
                    ? 'ml-auto max-w-xl border-[#222321]/15 bg-[#EAE3D7]'
                    : 'border-[rgba(34,35,33,0.1)] bg-[#F5F1E9]'
                }`}
              >
                <div className="eyebrow">{m.sender}</div>
                <p className="mt-1.5 whitespace-pre-line text-sm text-[#222321]">{m.text}</p>

                {m.recommendations && m.recommendations.length > 0 && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {m.recommendations.map((rec, idx) => (
                      <div key={`${rec.facilitySlug}-${idx}`} className="rounded-xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-4">
                        <div className="flex justify-between text-xs text-[#6F6A62]">
                          <span>{rec.facilityName} · {rec.city}</span>
                          <span className="font-mono-tabular font-semibold text-[#A88962]">₹{rec.basePriceInr}</span>
                        </div>
                        <div className="mt-1 font-medium text-[#222321]">{rec.resourceName}</div>
                        <div className="mt-0.5 text-xs text-[#6F6A62]">{rec.activityName} · Cap {rec.capacity}</div>
                        <Link to={`/facilities/${encodeURIComponent(rec.facilitySlug)}`} className="mt-3 inline-block">
                          <Button size="sm" variant="outline">Select &amp; Book <ArrowRight className="h-3 w-3" /></Button>
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {sending && <div className="rounded-xl bg-[#F5F1E9] p-4 text-sm text-[#6F6A62]">Searching verified arenas...</div>}
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); void sendMessage(input); }}
            className="mt-5 rounded-2xl border border-[rgba(34,35,33,0.15)] bg-[#F5F1E9] p-3"
          >
            <div className="flex flex-wrap gap-2 pb-3">
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => void sendMessage(preset)}
                  className="rounded-full border border-[rgba(34,35,33,0.15)] bg-[#FFFFFF] px-3 py-1 text-[11px] text-[#222321] hover:border-[#A88962] cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Describe your sport, locality, group size, or budget..."
                className="flex-1 bg-transparent px-2 text-sm text-[#222321] focus:outline-none"
              />
              <Button type="submit" size="sm" isLoading={sending}><Send className="h-3.5 w-3.5" /> Ask</Button>
            </div>
          </form>
        </section>

        <aside className="rounded-2xl border border-[rgba(34,35,33,0.12)] bg-[#FFFFFF] p-6">
          <p className="eyebrow">Tailored</p>
          <h2 className="font-display mt-1 text-2xl font-medium text-[#222321]">Recommended For You</h2>
          <div className="mt-4 space-y-3">
            {personalRecs.length === 0 ? (
              <p className="text-sm text-[#6F6A62]">Update your preferred city in Account Settings for tailored picks.</p>
            ) : (
              personalRecs.map((item, idx) => (
                <Link key={`${item.facilitySlug}-${idx}`} to={`/facilities/${encodeURIComponent(item.facilitySlug)}`} className="block rounded-xl border border-[rgba(34,35,33,0.1)] bg-[#F5F1E9] p-4 hover:border-[#A88962]">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A88962]">{item.categoryName} · {item.city}</div>
                  <div className="mt-1 font-medium text-[#222321]">{item.facilityName}</div>
                  <p className="mt-1 text-xs text-[#6F6A62]">{item.reasons.join(' · ')}</p>
                  <div className="mt-2 flex justify-between text-xs font-semibold">
                    <span className="font-mono-tabular">₹{item.basePriceInr}</span>
                    <span className="text-[#A88962]">Explore →</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
