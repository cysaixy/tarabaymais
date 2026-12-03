import React, { useEffect, useRef } from "react";
import type { ConversationMessage } from "./types";

export interface MessageListProps {
  subject: string;
  messages: ConversationMessage[];
}

export const MessageList: React.FC<MessageListProps> = ({
  subject,
  messages,
}) => {
  const listRef = useRef<HTMLDivElement>(null);

  // Sort by sentAt oldest first (or preserve order)
  const sortedMessages = [...messages].sort((a, b) => {
    if (!a.sentAt || !b.sentAt) return 0;
    return new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime();
  });

  // Auto-scroll to latest message when thread or messages change
  useEffect(() => {
    // Scroll the conversation only, never the page around it.
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, subject]);

  return (
    <div ref={listRef} className="min-h-0 max-h-[50vh] px-5 sm:px-7 pt-5 flex flex-col gap-3.5 flex-1 overflow-y-auto overscroll-contain w-full">
      {/* Subject as h2 */}
      <h2 className="break-words text-[20px] font-display font-black text-uling leading-snug">
        {subject}
      </h2>

      {/* Messages area */}
      <div className="flex flex-col gap-4 py-2 w-full flex-1">
        {sortedMessages.length === 0 ? (
          <div className="py-10 text-center text-gabi italic text-[15px]">
            Wala pang mensahe.
          </div>
        ) : (
          sortedMessages.map((msg) => {
            const isFarmer = msg.from === "farmer";

            if (isFarmer) {
              return (
                <div
                  key={msg.id}
                  className="flex min-w-0 flex-col items-start max-w-[85%] sm:max-w-[80%]"
                >
                  <span className="text-sm font-bold text-gabi mb-1 pl-1">
                    Magsasaka
                  </span>
                  <div className="max-w-full break-words bg-ulap text-uling rounded-[18px_18px_18px_4px] p-[12px_16px] text-base leading-relaxed ">
                    <p className="m-0 whitespace-pre-wrap break-words">{msg.text}</p>
                    {msg.photoUrl && (
                      <a href={msg.photoUrl} target="_blank" rel="noopener noreferrer" aria-label="Palakihin ang litrato ng magsasaka">
                        <img
                          src={msg.photoUrl}
                          alt="Litrato mula sa magsasaka"
                          className="mt-2.5 max-h-64 w-full rounded-xl object-cover"
                        />
                      </a>
                    )}
                    {msg.tag && (
                      <span className="inline-block mt-2 px-2.5 py-[3px] rounded-full text-sm font-display font-black bg-pula-soft text-pula-dark">
                        {msg.tag}
                      </span>
                    )}
                  </div>
                </div>
              );
            }

            // Officer message
            return (
              <div
                key={msg.id}
                className="flex min-w-0 flex-col items-end max-w-[85%] sm:max-w-[80%] ml-auto"
              >
                <span className="text-sm font-bold text-gabi mb-1 pr-1">
                  Technician
                </span>
                <div className="max-w-full break-words bg-palay text-white rounded-[18px_18px_4px_18px] p-[12px_16px] text-base leading-relaxed ">
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
