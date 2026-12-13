import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { WEBHOOK_URL } from '../config';
import inbarajAvatar from '../assets/avatar.png';

const QUICK_START_TOPICS = [
  {
    id: 'admissions',
    icon: '🎓',
    label: 'Admissions 2027',
    prompt: 'Tell me about Admissions 2027'
  },
  {
    id: 'courses',
    icon: '📚',
    label: 'Courses & Fees',
    prompt: 'What courses and fees are offered?'
  },
  {
    id: 'campus',
    icon: '🏛️',
    label: 'Campus Life',
    prompt: 'Tell me about campus life and facilities'
  }
];

function createSessionId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'session-' + Date.now() + '-' + Math.random().toString(36).substring(2, 9);
}

function createMessageId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
}

// Helper to format HH:mm time
function formatTime(timestamp) {
  const d = timestamp ? new Date(timestamp) : new Date();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

// Convert literal \n or \r\n to actual newlines
function normalizeNewlines(text) {
  if (typeof text !== 'string') return '';
  return text.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n');
}

// Render inline bold (**text**), URLs, and email addresses as React elements
function renderInlineTokens(text, keyPrefix) {
  const tokenRegex = /(\*\*[^*]+\*\*|https?:\/\/[^\s<>()]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={`${keyPrefix}-b-${idx}`}>{part.slice(2, -2)}</strong>;
    }

    if (/^https?:\/\//i.test(part)) {
      const trailingMatch = part.match(/[.,!?;:)]+$/);
      const cleanUrl = trailingMatch ? part.slice(0, -trailingMatch[0].length) : part;
      const trailing = trailingMatch ? trailingMatch[0] : '';
      return (
        <React.Fragment key={`${keyPrefix}-u-${idx}`}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="msg-link"
          >
            {cleanUrl}
          </a>
          {trailing}
        </React.Fragment>
      );
    }

    if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(part)) {
      return (
        <a
          key={`${keyPrefix}-e-${idx}`}
          href={`mailto:${part}`}
          className="msg-link"
        >
          {part}
        </a>
      );
    }

    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

// Declarative React renderer for message formatting (paragraphs, lists, bold, links)
function FormattedMessageText({ text }) {
  const normalized = normalizeNewlines(text);
  if (!normalized) return null;

  const lines = normalized.split('\n');
  const blocks = [];
  let listBuffer = null;

  const flushList = (keySeed) => {
    if (!listBuffer) return;
    const ListTag = listBuffer.type === 'ol' ? 'ol' : 'ul';
    blocks.push(
      <ListTag key={`list-${keySeed}`} className="msg-list">
        {listBuffer.items.map((itemText, itemIdx) => (
          <li key={`li-${keySeed}-${itemIdx}`}>
            {renderInlineTokens(itemText, `li-${keySeed}-${itemIdx}`)}
          </li>
        ))}
      </ListTag>
    );
    listBuffer = null;
  };

  lines.forEach((rawLine, lineIdx) => {
    const bulletMatch = rawLine.match(/^\s*(?:[-*•])\s+(.+)$/);
    const orderedMatch = rawLine.match(/^\s*\d+\.\s+(.+)$/);

    if (bulletMatch) {
      if (listBuffer && listBuffer.type !== 'ul') flushList(lineIdx);
      if (!listBuffer) listBuffer = { type: 'ul', items: [] };
      listBuffer.items.push(bulletMatch[1]);
      return;
    }

    if (orderedMatch) {
      if (listBuffer && listBuffer.type !== 'ol') flushList(lineIdx);
      if (!listBuffer) listBuffer = { type: 'ol', items: [] };
      listBuffer.items.push(orderedMatch[1]);
      return;
    }

    flushList(lineIdx);

    if (rawLine.trim() === '') {
      blocks.push(<div key={`gap-${lineIdx}`} className="msg-paragraph-gap" />);
    } else {
      blocks.push(
        <p key={`p-${lineIdx}`} className="msg-paragraph">
          {renderInlineTokens(rawLine, `p-${lineIdx}`)}
        </p>
      );
    }
  });

  flushList(lines.length);

  return <div className="message-text formatted-message">{blocks}</div>;
}

// Bot Avatar component using the MGR University logo crest
function BotAvatar({ className = '' }) {
  return (
    <div className={`avatar bot-avatar ${className}`} aria-hidden="true">
      <img
        src={inbarajAvatar}
        alt="Inbaraj Avatar"
        className="bot-avatar-img"
      />
    </div>
  );
}

// Swipeable Brochure Gallery component
function BrochureGallery({ urls, onImageClick }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [failedImages, setFailedImages] = useState({});
  const [loadedImages, setLoadedImages] = useState({});
  const [touchStartX, setTouchStartX] = useState(null);

  useEffect(() => {
    setCurrentIndex(0);
    setFailedImages({});
    setLoadedImages({});
  }, [urls]);

  if (!urls || urls.length === 0) return null;

  const total = urls.length;
  const safeIndex = Math.min(currentIndex, total - 1);
  const currentUrl = urls[safeIndex];
  const hasFailed = Boolean(failedImages[safeIndex]);
  const isImageLoaded = Boolean(loadedImages[safeIndex]);

  const handlePrev = (e) => {
    e.stopPropagation();
    if (safeIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleNext = (e) => {
    e.stopPropagation();
    if (safeIndex < total - 1) {
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const handleTouchStart = (e) => {
    setTouchStartX(e.changedTouches[0].clientX);
  };

  const handleTouchEnd = (e) => {
    if (touchStartX === null) return;
    const diff = e.changedTouches[0].clientX - touchStartX;
    if (diff > 40 && safeIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    } else if (diff < -40 && safeIndex < total - 1) {
      setCurrentIndex((prev) => prev + 1);
    }
    setTouchStartX(null);
  };

  const handleImageKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onImageClick(currentUrl, safeIndex, urls);
    }
  };

  return (
    <div
      className="brochure-gallery"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Gallery Header */}
      <div className="gallery-header">
        <div className="gallery-title">
          <svg className="icon-doc" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
            <polyline points="10 9 9 9 8 9" />
          </svg>
          <span>College Brochure</span>
        </div>
        <span className="gallery-counter">{safeIndex + 1} / {total}</span>
      </div>

      {/* Main Image Area with Left/Right Buttons */}
      <div className="gallery-main">
        {hasFailed ? (
          <div className="gallery-fallback">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="fallback-icon">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <line x1="21" y1="15" x2="16" y2="10" />
              <line x1="3" y1="21" x2="9" y2="15" />
              <line x1="2" y1="2" x2="22" y2="22" />
            </svg>
            <p className="fallback-text">Brochure image unavailable</p>
          </div>
        ) : (
          <div
            className="gallery-image-wrap"
            onClick={() => onImageClick(currentUrl, safeIndex, urls)}
            onKeyDown={handleImageKeyDown}
            role="button"
            tabIndex="0"
            aria-label={`View full size brochure page ${safeIndex + 1}`}
          >
            {!isImageLoaded && <div className="gallery-loading-shimmer" aria-hidden="true" />}
            <img
              src={currentUrl}
              alt={`Brochure Page ${safeIndex + 1}`}
              className={`gallery-image ${isImageLoaded ? 'is-loaded' : 'is-loading'}`}
              loading="lazy"
              referrerPolicy="no-referrer"
              onLoad={() => setLoadedImages((prev) => ({ ...prev, [safeIndex]: true }))}
              onError={() => setFailedImages((prev) => ({ ...prev, [safeIndex]: true }))}
            />
            <div className="gallery-zoom-overlay">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
                <line x1="11" y1="8" x2="11" y2="14" />
                <line x1="8" y1="11" x2="14" y2="11" />
              </svg>
              <span>Click to enlarge</span>
            </div>
          </div>
        )}

        {/* Left Arrow Button */}
        {total > 1 && (
          <button
            type="button"
            className="gallery-nav-btn btn-prev"
            onClick={handlePrev}
            disabled={safeIndex === 0}
            aria-label="Previous brochure page"
            title="Previous page"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
        )}

        {/* Right Arrow Button */}
        {total > 1 && (
          <button
            type="button"
            className="gallery-nav-btn btn-next"
            onClick={handleNext}
            disabled={safeIndex === total - 1}
            aria-label="Next brochure page"
            title="Next page"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        )}
      </div>

      {/* Small Dots */}
      {total > 1 && (
        <div className="gallery-dots" role="tablist" aria-label="Brochure pages">
          {urls.map((_, idx) => (
            <button
              key={idx}
              type="button"
              className={`gallery-dot ${idx === safeIndex ? 'active' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                setCurrentIndex(idx);
              }}
              aria-label={`Go to page ${idx + 1}`}
              aria-selected={idx === safeIndex}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// Header Component
function ChatHeader({ isMenuOpen, setIsMenuOpen, onNewChat, onOpenHistory, menuRef }) {
  return (
    <header className="chat-header">
      <div className="header-left">
        <div className="avatar-wrapper">
          <BotAvatar className="avatar-header" />
          <span className="online-dot" title="Inbaraj is online" aria-label="Online indicator"></span>
        </div>

        <div className="header-info">
          <div className="header-title-row">
            <h1 className="bot-name">Inbaraj</h1>
            <span className="badge-ai">Campus Advisor</span>
          </div>
          <div className="college-row">
            <svg className="icon-college" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
              <path d="M6 12v5c3 3 9 3 12 0v-5" />
            </svg>
            <p className="college-name" title="Dr. MGR Educational and Research Institute (Chennai)">
              Dr. MGR Educational &amp; Research Institute
            </p>
          </div>
        </div>
      </div>

      <div className="header-right" ref={menuRef}>
        <button
          type="button"
          className="icon-dots-btn"
          onClick={() => setIsMenuOpen((prev) => !prev)}
          aria-label="More options"
          aria-expanded={isMenuOpen}
          title="Options menu"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="icon-dots" aria-hidden="true">
            <circle cx="12" cy="5" r="2" />
            <circle cx="12" cy="12" r="2" />
            <circle cx="12" cy="19" r="2" />
          </svg>
        </button>

        {isMenuOpen && (
          <div className="dropdown-menu" role="menu">
            <button
              type="button"
              className="dropdown-item"
              role="menuitem"
              onClick={onNewChat}
            >
              <svg className="menu-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span>New conversation</span>
            </button>

            <button
              type="button"
              className="dropdown-item"
              role="menuitem"
              onClick={onOpenHistory}
            >
              <svg className="menu-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <span>Chat history</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

// Greeting / Start Screen Component
function StartScreen({ onStartConversation, onQuickTopic }) {
  return (
    <div className="start-screen">
      <div className="start-aura">
        <BotAvatar className="avatar-start" />
      </div>

      <div className="start-badge-pill">
        <span className="sparkle-icon">🎓</span>
        <span>Official Admissions Assistant</span>
      </div>

      <h2 className="start-title">Hello! I'm Inbaraj</h2>
      <p className="start-description">
        Welcome to <strong>Dr. MGR Educational and Research Institute</strong>, Chennai.
        Ask me about admissions, degree courses, fees, or campus facilities.
      </p>

      <div className="start-features-grid" role="group" aria-label="Quick topics">
        {QUICK_START_TOPICS.map((topic) => (
          <button
            key={topic.id}
            type="button"
            className="feature-chip"
            onClick={() => onQuickTopic(topic.prompt)}
            title={`Ask about ${topic.label}`}
          >
            <span className="feature-icon" aria-hidden="true">{topic.icon}</span>
            <span>{topic.label}</span>
          </button>
        ))}
      </div>

      <button
        type="button"
        className="start-button"
        onClick={onStartConversation}
        aria-label="Start Conversation"
      >
        <span>Start Conversation</span>
        <svg
          className="icon-arrow"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12h14" />
          <path d="m12 5 7 7-7 7" />
        </svg>
      </button>
    </div>
  );
}

// Message Bubble Component
function MessageBubble({ msg, copiedId, onCopy, onRetry, isLoading, onImageClick }) {
  const brochureList = (Array.isArray(msg.brochure_urls) && msg.brochure_urls.length > 0)
    ? msg.brochure_urls
    : (msg.brochure_url ? [msg.brochure_url] : []);

  return (
    <div className={`message-row ${msg.sender === 'user' ? 'message-row-user' : 'message-row-bot'}`}>
      {msg.sender === 'bot' && <BotAvatar className="avatar-message" />}

      <div className="message-wrapper">
        <div className={`message-bubble ${msg.sender === 'user' ? 'bubble-user' : 'bubble-bot'} ${msg.isError ? 'bubble-error' : ''}`}>
          <FormattedMessageText text={msg.text} />

          {brochureList.length > 0 && (
            <BrochureGallery
              urls={brochureList}
              onImageClick={onImageClick}
            />
          )}

          {msg.sender === 'bot' && (
            <div className="bot-bubble-actions">
              {msg.isError && msg.retryPrompt && (
                <button
                  type="button"
                  className="action-icon-btn retry-btn"
                  onClick={() => onRetry(msg.retryPrompt, msg.retryIsStart)}
                  disabled={isLoading}
                  title="Retry sending message"
                  aria-label="Retry sending message"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="23 4 23 10 17 10" />
                    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                  </svg>
                  <span>Retry</span>
                </button>
              )}
              <button
                type="button"
                className="action-icon-btn"
                onClick={() => onCopy(msg.id, msg.text)}
                title="Copy text"
                aria-label="Copy response text"
              >
                {copiedId === msg.id ? (
                  <span className="copied-text">✓ Copied</span>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                )}
              </button>
            </div>
          )}
        </div>

        <span className={`message-time ${msg.sender === 'user' ? 'time-user' : 'time-bot'}`}>
          {formatTime(msg.timestamp)}
        </span>
      </div>
    </div>
  );
}

// Composer Footer Component
function ChatComposer({ value, onChange, onSend, isLoading, textareaRef }) {
  // Declaratively keep textarea height synchronized with React value
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    if (!value) return;
    const computedHeight = Math.min(Math.max(textarea.scrollHeight, 40), 120);
    textarea.style.height = `${computedHeight}px`;
  }, [value, textareaRef]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!value.trim() || isLoading) return;
      onSend();
    }
  };

  return (
    <footer className="chat-footer">
      <div className="composer-wrapper">
        <textarea
          ref={textareaRef}
          className="chat-textarea"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isLoading ? 'Inbaraj is replying...' : 'Ask Inbaraj a question...'}
          rows={1}
          aria-label="Type your message"
        />
        <button
          type="button"
          className="send-button"
          onClick={onSend}
          disabled={isLoading || !value.trim()}
          aria-label="Send message"
          title="Send message"
        >
          <svg
            className="icon-send"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m22 2-7 20-4-9-9-4Z" />
            <path d="M22 2 11 13" />
          </svg>
        </button>
      </div>
    </footer>
  );
}

// Lightbox Modal Component
function LightboxModal({ lightboxData, onChangeIndex, onClose }) {
  if (!lightboxData) return null;

  const hasMultiple = lightboxData.urls && lightboxData.urls.length > 1;

  return (
    <div
      className="lightbox-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Brochure full view"
    >
      <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="lightbox-close"
          onClick={onClose}
          aria-label="Close enlarged brochure"
        >
          &times;
        </button>
        <div className="lightbox-img-wrap">
          <img
            src={lightboxData.url}
            alt={`Enlarged College Brochure Page ${lightboxData.index + 1}`}
            className="lightbox-img"
            referrerPolicy="no-referrer"
          />
        </div>
        {hasMultiple && (
          <div className="lightbox-footer-bar">
            <button
              type="button"
              className="lightbox-nav-btn"
              disabled={lightboxData.index === 0}
              onClick={() => onChangeIndex(lightboxData.index - 1)}
              aria-label="Previous image"
            >
              ‹ Prev
            </button>
            <span className="lightbox-counter">
              Page {lightboxData.index + 1} of {lightboxData.urls.length}
            </span>
            <button
              type="button"
              className="lightbox-nav-btn"
              disabled={lightboxData.index === lightboxData.urls.length - 1}
              onClick={() => onChangeIndex(lightboxData.index + 1)}
              aria-label="Next image"
            >
              Next ›
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Chat History Modal Component
function HistoryModal({ isOpen, historyList, currentSessionId, onClose, onLoadSession, onDeleteItem, onClearAll }) {
  if (!isOpen) return null;

  return (
    <div
      className="history-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Chat history"
    >
      <div className="history-modal" onClick={(e) => e.stopPropagation()}>
        <div className="history-header">
          <div className="history-title-wrap">
            <svg className="history-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <h3>Chat History</h3>
          </div>
          <button
            type="button"
            className="history-close-btn"
            onClick={onClose}
            aria-label="Close chat history"
          >
            &times;
          </button>
        </div>

        <div className="history-list">
          {historyList.length === 0 ? (
            <div className="history-empty">
              <p>No previous conversations yet.</p>
              <span>Conversations you have will appear here automatically.</span>
            </div>
          ) : (
            historyList.map((item) => (
              <div
                key={item.id}
                className={`history-item ${item.id === currentSessionId ? 'active-session' : ''}`}
                onClick={() => onLoadSession(item)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onLoadSession(item);
                  }
                }}
                role="button"
                tabIndex="0"
              >
                <div className="history-item-main">
                  <div className="history-title-row">
                    <span className="history-item-title">{item.title}</span>
                    {item.id === currentSessionId && <span className="active-pill">Current</span>}
                  </div>
                  <span className="history-item-meta">
                    {new Date(item.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} • {item.messages?.length || 0} messages
                  </span>
                </div>
                <button
                  type="button"
                  className="history-delete-btn"
                  onClick={(e) => onDeleteItem(e, item.id)}
                  title="Delete this conversation"
                  aria-label="Delete conversation"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  </svg>
                </button>
              </div>
            ))
          )}
        </div>

        {historyList.length > 0 && (
          <div className="history-footer">
            <button
              type="button"
              className="history-clear-all"
              onClick={onClearAll}
            >
              Clear all history
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Chatbot() {
  // Session ID management
  const [sessionId, setSessionId] = useState(() => {
    const saved = sessionStorage.getItem('inbaraj_chat_sessionId');
    if (saved) return saved;
    const newId = createSessionId();
    sessionStorage.setItem('inbaraj_chat_sessionId', newId);
    return newId;
  });

  // Messages management
  const [messages, setMessages] = useState(() => {
    try {
      const saved = sessionStorage.getItem('inbaraj_chat_messages');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Conversation started state
  const [hasStarted, setHasStarted] = useState(() => {
    const savedFlag = sessionStorage.getItem('inbaraj_chat_hasStarted');
    if (savedFlag === 'true') return true;
    try {
      const savedMsgs = sessionStorage.getItem('inbaraj_chat_messages');
      if (savedMsgs && JSON.parse(savedMsgs).length > 0) return true;
    } catch {}
    return false;
  });

  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [lightboxData, setLightboxData] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [showScrollDown, setShowScrollDown] = useState(false);

  // 3-dots Menu & Chat History state
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyList, setHistoryList] = useState(() => {
    try {
      const saved = localStorage.getItem('inbaraj_chat_history_list');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const messagesAreaRef = useRef(null);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const menuRef = useRef(null);
  const copyTimerRef = useRef(null);

  // Sync messages to sessionStorage
  useEffect(() => {
    sessionStorage.setItem('inbaraj_chat_messages', JSON.stringify(messages));
  }, [messages]);

  useEffect(() => {
    sessionStorage.setItem('inbaraj_chat_hasStarted', hasStarted ? 'true' : 'false');
  }, [hasStarted]);

  // Save/update session in history list only when messages are actually updated during chat
  const upsertHistory = useCallback((targetSessionId, nextMessages) => {
    if (!nextMessages || nextMessages.length === 0) return;
    setHistoryList((prev) => {
      const existing = prev.find((item) => item.id === targetSessionId);
      const firstUser = nextMessages.find((m) => m.sender === 'user')?.text || 'Conversation';
      const title = firstUser.length > 36 ? firstUser.substring(0, 36) + '...' : firstUser;
      const entry = {
        id: targetSessionId,
        title,
        timestamp: existing && existing.messages?.length === nextMessages.length
          ? existing.timestamp
          : Date.now(),
        messages: nextMessages
      };
      const filtered = prev.filter((item) => item.id !== targetSessionId);
      const updated = [entry, ...filtered].slice(0, 25);
      try {
        localStorage.setItem('inbaraj_chat_history_list', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, []);

  // Auto-scroll when messages update or loading state changes
  const scrollToBottom = useCallback((behavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  }, []);

  useEffect(() => {
    scrollToBottom('smooth');
  }, [messages, isLoading, scrollToBottom]);

  // Focus textarea when conversation starts
  useEffect(() => {
    if (hasStarted && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [hasStarted]);

  // Cleanup copy timer on unmount
  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Close dropdown menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keyboard navigation for modals and lightbox
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLightboxData(null);
        setIsMenuOpen(false);
        setIsHistoryOpen(false);
        return;
      }

      if (lightboxData && lightboxData.urls && lightboxData.urls.length > 1) {
        if (e.key === 'ArrowLeft' && lightboxData.index > 0) {
          const newIdx = lightboxData.index - 1;
          setLightboxData({
            url: lightboxData.urls[newIdx],
            index: newIdx,
            urls: lightboxData.urls
          });
        } else if (e.key === 'ArrowRight' && lightboxData.index < lightboxData.urls.length - 1) {
          const newIdx = lightboxData.index + 1;
          setLightboxData({
            url: lightboxData.urls[newIdx],
            index: newIdx,
            urls: lightboxData.urls
          });
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxData]);

  // Track scroll position to toggle scroll-to-bottom button
  const handleMessagesScroll = () => {
    const el = messagesAreaRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distanceFromBottom > 120);
  };

  // Send message to webhook
  const sendMessage = async (text, isStart = false, skipAppendUser = false) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    let baseMessages = messages;
    if (!skipAppendUser) {
      const userMessage = {
        id: createMessageId('user'),
        sender: 'user',
        text: trimmed,
        timestamp: new Date().toISOString()
      };
      baseMessages = [...messages, userMessage];
      setMessages(baseMessages);
      upsertHistory(sessionId, baseMessages);
    }

    setHasStarted(true);
    setInputValue('');
    setIsLoading(true);

    try {
      const payload = {
        sessionId,
        start: isStart,
        message: trimmed
      };

      const response = await fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      // Tolerant response parsing
      let replyText = '';
      let brochureUrls = [];

      if (typeof data === 'string') {
        replyText = data;
      } else {
        let item = data;
        if (Array.isArray(data)) {
          item = data[0] || {};
        }
        const root = (item && item.data && typeof item.data === 'object' && !Array.isArray(item.data))
          ? item.data
          : item;

        const rawReply = root?.reply ?? root?.output ?? item?.reply ?? item?.output ?? item?.message ?? item?.text;
        if (rawReply !== undefined && rawReply !== null) {
          replyText = typeof rawReply === 'object' ? JSON.stringify(rawReply) : String(rawReply);
        }

        const rawUrls = root?.brochure_urls ?? item?.brochure_urls;
        if (Array.isArray(rawUrls)) {
          brochureUrls = rawUrls.filter((u) => typeof u === 'string' && u.trim());
        } else if (typeof rawUrls === 'string' && rawUrls.trim()) {
          brochureUrls = [rawUrls.trim()];
        }

        const singleUrl = root?.brochure_url || root?.brochureUrl || item?.brochure_url || item?.brochureUrl;
        if (brochureUrls.length === 0 && typeof singleUrl === 'string' && singleUrl.trim()) {
          brochureUrls = [singleUrl.trim()];
        }
      }

      if (!replyText && brochureUrls.length === 0) {
        throw new Error('Empty response from webhook');
      }

      const botMessage = {
        id: createMessageId('bot'),
        sender: 'bot',
        text: replyText,
        brochure_urls: brochureUrls.length > 0 ? brochureUrls : null,
        brochure_url: brochureUrls.length > 0 ? brochureUrls[0] : null,
        timestamp: new Date().toISOString()
      };

      setMessages((prev) => {
        const cleaned = skipAppendUser ? prev.filter((m) => !m.isError) : prev;
        const next = [...cleaned, botMessage];
        upsertHistory(sessionId, next);
        return next;
      });
    } catch (err) {
      console.error('Webhook error:', err);
      const errorMessage = {
        id: createMessageId('bot'),
        sender: 'bot',
        text: 'Sorry, something went wrong. Please try again.',
        isError: true,
        retryPrompt: trimmed,
        retryIsStart: isStart,
        brochure_urls: null,
        brochure_url: null,
        timestamp: new Date().toISOString()
      };
      setMessages((prev) => {
        const cleaned = skipAppendUser ? prev.filter((m) => !m.isError) : prev;
        const next = [...cleaned, errorMessage];
        upsertHistory(sessionId, next);
        return next;
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Start conversation button click handler
  const handleStartConversation = () => {
    sendMessage('Start Conversation', true);
  };

  // Copy message text helper with clipboard fallback
  const handleCopyText = (msgId, text) => {
    const cleanText = normalizeNewlines(text);
    const markCopied = () => {
      setCopiedId(msgId);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedId(null), 2000);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(cleanText).then(markCopied).catch(() => {});
      return;
    }

    try {
      const temp = document.createElement('textarea');
      temp.value = cleanText;
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      markCopied();
    } catch {}
  };

  // Reset chat / new chat
  const handleNewChat = () => {
    const newId = createSessionId();
    setSessionId(newId);
    sessionStorage.setItem('inbaraj_chat_sessionId', newId);
    setMessages([]);
    sessionStorage.removeItem('inbaraj_chat_messages');
    setHasStarted(false);
    sessionStorage.setItem('inbaraj_chat_hasStarted', 'false');
    setInputValue('');
    setIsLoading(false);
    setIsMenuOpen(false);
    setShowScrollDown(false);
  };

  // Load a chat from history
  const handleLoadSession = (historyItem) => {
    if (!historyItem) return;
    setSessionId(historyItem.id);
    sessionStorage.setItem('inbaraj_chat_sessionId', historyItem.id);
    setMessages(historyItem.messages || []);
    setHasStarted(true);
    sessionStorage.setItem('inbaraj_chat_hasStarted', 'true');
    setIsHistoryOpen(false);
  };

  // Delete an individual history item
  const handleDeleteHistoryItem = (e, idToDelete) => {
    e.stopPropagation();
    setHistoryList((prev) => {
      const updated = prev.filter((item) => item.id !== idToDelete);
      try {
        localStorage.setItem('inbaraj_chat_history_list', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  // Clear all history
  const handleClearAllHistory = () => {
    setHistoryList([]);
    try {
      localStorage.removeItem('inbaraj_chat_history_list');
    } catch {}
  };

  const handleLightboxIndexChange = (newIdx) => {
    if (!lightboxData || !lightboxData.urls) return;
    setLightboxData({
      url: lightboxData.urls[newIdx],
      index: newIdx,
      urls: lightboxData.urls
    });
  };

  return (
    <div className="chat-card" role="region" aria-label="College AI Chatbot">
      <ChatHeader
        isMenuOpen={isMenuOpen}
        setIsMenuOpen={setIsMenuOpen}
        onNewChat={handleNewChat}
        onOpenHistory={() => {
          setIsMenuOpen(false);
          setIsHistoryOpen(true);
        }}
        menuRef={menuRef}
      />

      {/* MESSAGE AREA */}
      <main
        ref={messagesAreaRef}
        className="messages-area"
        onScroll={handleMessagesScroll}
        tabIndex="0"
        aria-label="Conversation messages"
      >
        {!hasStarted && messages.length === 0 ? (
          <StartScreen
            onStartConversation={handleStartConversation}
            onQuickTopic={(prompt) => sendMessage(prompt, false)}
          />
        ) : (
          <div className="messages-list" aria-live="polite">
            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                msg={msg}
                copiedId={copiedId}
                onCopy={handleCopyText}
                onRetry={(retryPrompt, retryIsStart) => sendMessage(retryPrompt, retryIsStart, true)}
                isLoading={isLoading}
                onImageClick={(url, idx, allUrls) => {
                  setLightboxData({ url, index: idx, urls: allUrls });
                }}
              />
            ))}

            {/* Modern Typing indicator */}
            {isLoading && (
              <div className="message-row message-row-bot">
                <BotAvatar className="avatar-message" />
                <div className="message-wrapper">
                  <div className="message-bubble bubble-bot typing-bubble" aria-label="Inbaraj is typing">
                    <span className="typing-dot dot-1"></span>
                    <span className="typing-dot dot-2"></span>
                    <span className="typing-dot dot-3"></span>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </main>

      {/* SCROLL TO BOTTOM BUTTON */}
      {hasStarted && showScrollDown && (
        <button
          type="button"
          className="scroll-bottom-btn"
          onClick={() => scrollToBottom('smooth')}
          aria-label="Scroll to latest messages"
          title="Scroll to bottom"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      )}

      {/* INPUT AREA (Hidden until conversation starts) */}
      {hasStarted && (
        <ChatComposer
          value={inputValue}
          onChange={setInputValue}
          onSend={() => sendMessage(inputValue, false)}
          isLoading={isLoading}
          textareaRef={textareaRef}
        />
      )}

      <LightboxModal
        lightboxData={lightboxData}
        onChangeIndex={handleLightboxIndexChange}
        onClose={() => setLightboxData(null)}
      />

      <HistoryModal
        isOpen={isHistoryOpen}
        historyList={historyList}
        currentSessionId={sessionId}
        onClose={() => setIsHistoryOpen(false)}
        onLoadSession={handleLoadSession}
        onDeleteItem={handleDeleteHistoryItem}
        onClearAll={handleClearAllHistory}
      />
    </div>
  );
}
