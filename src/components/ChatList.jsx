"use client";
import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { MessageSquare, Clock, ChevronRight, Loader2 } from 'lucide-react';
import { chatApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import Link from 'next/link';

export default function ChatList({ onSelectChat }) {
  const { isAuthenticated } = useAuth();
  const [rooms, setRooms] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated) { setIsLoading(false); return; }
    chatApi.getRooms()
      .then((res) => {
        const data = res?.data?.rooms ?? res?.data ?? (Array.isArray(res) ? res : null);
        if (Array.isArray(data)) {
          setRooms(data);
        }
      })
      .catch(() => setRooms([]))
      .finally(() => setIsLoading(false));
  }, [isAuthenticated]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-brand-teal" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-6">
        <h3 className="font-serif text-2xl text-brand-earth">Recent Messages</h3>
        <span className="bg-brand-teal/10 text-brand-teal text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-widest">
          {rooms.length} Active
        </span>
      </div>

      <div className="space-y-3">
        {rooms.map((room) => {
          const name = room.participantName || room.participants?.find(p => p.id !== room.currentUserId)?.firstName || 'User';
          const photo = room.participantPhoto || room.participants?.find(p => p.id !== room.currentUserId)?.avatarUrl || `https://picsum.photos/seed/${room.id}/100/100`;
          const lastMsg = room.lastMessage?.text || room.lastMessage || 'Start a conversation';
          const unread = room.unreadCount || 0;
          const time = room.updatedAt ? new Date(room.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

          return (
            <Link key={room.id} href={`/messages?chatId=${room.id}`} className="block">
              <motion.div
                whileHover={{ x: 4 }}
                className="bg-white/50 backdrop-blur-sm p-2 md:p-4 rounded-3xl border border-brand-earth/5 hover:border-brand-teal/30 hover:bg-white transition-all group"
              >
                <div className="flex items-center space-x-4">
                  <div className="relative">
                    <img src={photo} alt={name} className="w-12 h-12 rounded-2xl object-cover shadow-sm" />
                    {unread > 0 && (
                      <span className="absolute -top-1 -right-1 w-5 h-5 bg-brand-teal text-white text-[10px] font-bold flex items-center justify-center rounded-full border-2 border-white shadow-lg">
                        {unread}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-1">
                      <h4 className="font-bold text-sm text-brand-earth truncate">{name}</h4>
                      <span className="text-[10px] text-brand-earth/40 font-medium flex items-center">
                        <Clock className="w-3 h-3 mr-1" />{time}
                      </span>
                    </div>
                    <p className="text-xs text-brand-earth/60 truncate leading-relaxed">{lastMsg}</p>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-brand-earth/5 flex items-center justify-center group-hover:bg-brand-teal group-hover:text-white transition-all">
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </div>
              </motion.div>
            </Link>
          );
        })}
      </div>

      {rooms.length === 0 && (
        <div className="text-center py-12 bg-white/30 rounded-[32px] border-2 border-dashed border-brand-earth/10">
          <MessageSquare className="w-10 h-10 text-brand-earth/20 mx-auto mb-4" />
          <p className="text-sm font-medium text-brand-earth/40">No messages yet</p>
        </div>
      )}

      <Link
        href="/messages"
        className="block mt-6 text-center text-[10px] font-bold uppercase tracking-widest text-brand-earth/40 hover:text-brand-teal transition-colors"
      >
        View All Conversations
      </Link>
    </div>
  );
}
