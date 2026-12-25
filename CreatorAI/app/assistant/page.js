"use client";

import { useState, useEffect, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import Footer from "@/components/Footer";
import {
  Send, Sparkles, TrendingUp, BarChart3, DollarSign,
  PieChart, AlertCircle, ArrowUpRight, Target
} from "lucide-react";

const SUGGESTED_PROMPTS = [
  "Which moments from my latest footage should become clips?",
  "What hooks did my workflow write, and which is strongest?",
  "Summarise my production patterns this week",
  "Which assets haven't I used in a workflow yet?",
  "What should I post next, and on which platform?"
];

const WELCOME = {
  id: 1,
  role: "assistant",
  content: "Hi! I'm Creator Intelligence. I know your workflows, agent results, assets and clips. Ask me what to cut, what to post next, or how your production is going.",
  timestamp: ""
};

const time = () => new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

export default function Assistant() {
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [stats, setStats] = useState(null);
  const scrollRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    fetch('/api/dashboard/stats')
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => setStats(data?.stats || null))
      .catch(() => {});
  }, []);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || isTyping) return;

    const userMessage = { id: Date.now(), role: "user", content: text, timestamp: time() };
    const history = [...messages.filter((message) => message.id !== WELCOME.id), userMessage];
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsTyping(true);

    try {
      const response = await fetch('/api/creatorai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history.map(({ role, content }) => ({ role, content })) }),
      });
      const data = await response.json().catch(() => ({}));
      const content = response.ok ? data.reply : (data.error || 'The assistant could not answer right now.');
      setMessages((prev) => [...prev, { id: Date.now() + 1, role: "assistant", content, timestamp: time() }]);
    } catch {
      setMessages((prev) => [...prev, { id: Date.now() + 1, role: "assistant", content: 'The assistant could not answer right now.', timestamp: time() }]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handlePromptClick = (prompt) => {
    setInput(prompt);
    textareaRef.current?.focus();
  };

  return (
    <>
    <div className="min-h-screen w-full flex items-center justify-center p-4 relative overflow-hidden pb-20">
      {/* Animated Background Elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-brand-500/10 rounded-full blur-3xl animate-pulse" style={{ animationDuration: '4s' }} />
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-brand-500/10 rounded-full blur-3xl animate-pulse" style={{ animationDuration: '6s', animationDelay: '1s' }} />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-brand-500/5 rounded-full blur-3xl animate-pulse" style={{ animationDuration: '8s', animationDelay: '2s' }} />
      </div>

      <div className="w-full max-w-5xl relative z-10">
        {/* Header */}
        <div className="mb-6 text-center animate-fade-in">
          <div className="flex items-center justify-center gap-3 mb-3">
            <div className="relative">
              <div className="w-12 h-12 rounded-full bg-[linear-gradient(135deg,#edf0ff,#8798ff)] text-[#161827] flex items-center justify-center shadow-lg">
                <Sparkles className="h-6 w-6 text-white" />
              </div>
              <div className="absolute -top-1 -right-1 w-3 h-3 bg-brand-400 rounded-full animate-ping" />
              <div className="absolute -top-1 -right-1 w-3 h-3 bg-brand-400 rounded-full" />
            </div>
            <div>
              <h1 className="text-3xl text-foreground">CreatorAI</h1>
              <p className="text-sm text-brand-500">Creator Intelligence</p>
            </div>
          </div>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Ask about your content, assets, clips and production patterns. Answers come from your own workspace.
          </p>
        </div>

        {/* Chat Container */}
        <Card className="border-border/40 backdrop-blur-xl bg-card/50 shadow-2xl overflow-hidden animate-slide-up">
          <div className="flex flex-col h-[600px]">
            {/* Messages Area */}
            <ScrollArea className="flex-1 p-6" ref={scrollRef}>
              <div className="space-y-6">
                {messages.map((message, index) => (
                  <div
                    key={message.id}
                    className={`flex gap-4 animate-message-slide ${
                      message.role === 'user' ? 'flex-row-reverse' : ''
                    }`}
                    style={{ animationDelay: `${index * 0.1}s` }}
                  >
                    {/* Avatar */}
                    <div className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${
                      message.role === 'assistant'
                        ? 'bg-[linear-gradient(135deg,#edf0ff,#8798ff)] text-[#161827] shadow-lg'
                        : 'bg-muted'
                    }`}>
                      {message.role === 'assistant' ? (
                        <Sparkles className="h-5 w-5 text-white" />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-brand-500" />
                      )}
                    </div>

                    {/* Message Content */}
                    <div className={`flex-1 space-y-2 ${message.role === 'user' ? 'flex flex-col items-end' : ''}`}>
                      <div
                        className={`inline-block max-w-[80%] rounded-2xl px-4 py-3 ${
                          message.role === 'assistant'
                            ? 'bg-muted/50 text-foreground border border-border/40'
                            : 'bg-primary text-primary-foreground hover:bg-primary/90 btn-glow'
                        } shadow-sm hover:shadow-md transition-shadow`}
                      >
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">
                          {message.content}
                        </p>
                      </div>
                      <span className="text-xs text-muted-foreground px-2">
                        {message.timestamp}
                      </span>
                    </div>
                  </div>
                ))}

                {/* Typing Indicator */}
                {isTyping && (
                  <div className="flex gap-4 animate-message-slide">
                    <div className="shrink-0 w-10 h-10 rounded-full bg-[linear-gradient(135deg,#edf0ff,#8798ff)] text-[#161827] flex items-center justify-center shadow-lg">
                      <Sparkles className="h-5 w-5 text-white" />
                    </div>
                    <div className="bg-muted/50 border border-border/40 rounded-2xl px-4 py-3 shadow-sm">
                      <div className="flex gap-1">
                        <div className="w-2 h-2 bg-brand-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                        <div className="w-2 h-2 bg-brand-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                        <div className="w-2 h-2 bg-brand-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>

            {/* Suggested Prompts */}
            {messages.length === 1 && (
              <div className="px-6 py-4 border-t border-border/40 bg-muted/20 animate-fade-in">
                <p className="text-xs font-medium text-foreground/75 mb-3">Suggested prompts:</p>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTED_PROMPTS.map((prompt, idx) => (
                    <Button
                      key={idx}
                      variant="outline"
                      size="sm"
                      className="text-xs hover:bg-brand-500/10 hover:text-brand-600 hover:border-brand-500/30 transition-all hover:scale-105"
                      onClick={() => handlePromptClick(prompt)}
                    >
                      {prompt}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {/* Input Area */}
            <div className="p-4 border-t border-border/40 bg-background/50 backdrop-blur-sm">
              <div className="flex gap-3 items-end">
                <div className="flex-1 relative">
                  <Textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask about your story, check character consistency, or get creative suggestions..."
                    className="resize-none min-h-[60px] max-h-[120px] pr-12 bg-background/80 border-border/60 focus:border-brand-500/50 focus:ring-brand-500/20 transition-all"
                    rows={1}
                  />
                  <div className="absolute bottom-3 right-3">
                    <Badge variant="outline" className="text-xs">
                      <AlertCircle className="h-3 w-3 mr-1" />
                      Press Enter to send
                    </Badge>
                  </div>
                </div>
                <Button
                  onClick={handleSend}
                  disabled={!input.trim() || isTyping}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow h-[60px] px-6 transition-all disabled:opacity-50"
                >
                  <Send className="h-5 w-5" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground mt-2 text-center">
                Press <kbd className="px-1.5 py-0.5 rounded bg-muted text-foreground">Enter</kbd> to send, <kbd className="px-1.5 py-0.5 rounded bg-muted text-foreground">Shift + Enter</kbd> for new line
              </p>
            </div>
          </div>
        </Card>

        {/* Quick Stats */}
        <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4 animate-fade-in" style={{ animationDelay: '0.3s' }}>
          {[
            { icon: Target, label: "Workflows", value: stats ? String(stats.totalWorkflows ?? 0) : "—" },
            { icon: TrendingUp, label: "Completed", value: stats ? String(stats.statusCounts?.completed ?? 0) : "—" },
            { icon: BarChart3, label: "Generated clips", value: stats ? String(stats.totalVideos ?? 0) : "—" },
            { icon: Sparkles, label: "Script versions", value: stats ? String(stats.totalVersions ?? 0) : "—" }
          ].map((stat, idx) => (
            <Card
              key={idx}
              className="p-4 border-border/40 backdrop-blur-sm bg-card/30 hover:bg-card/50 transition-all hover:scale-105 cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-brand-500/10 text-brand-500 group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                  <stat.icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{stat.label}</p>
                  <p className="text-sm font-semibold text-foreground">{stat.value}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Footer */}
    </div>
      <Footer />
      </>
  );
}
