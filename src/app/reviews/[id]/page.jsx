"use client";
import React, { useEffect, useState, Suspense } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Star, MessageSquare, Calendar, CheckCircle2, Loader2 } from 'lucide-react';
import { reviewsApi } from '@/lib/api';
import { useRouter, useParams, useSearchParams } from 'next/navigation';

function ReviewsContent() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();

  const entityId = params.id;
  const type = searchParams.get('type') || 'guide';

  const [entityInfo, setEntityInfo] = useState({
    name: '', photo: '', role: '', rating: 0, reviewCount: 0, reviews: []
  });
  const [isLoading, setIsLoading] = useState(true);

  const typeMap = { guide: 'GUIDE', driver: 'DRIVER', stay: 'STAY', trip: 'GUIDE', experience: 'GUIDE' };
  const backendType = typeMap[type] || 'GUIDE';

  useEffect(() => {
    setIsLoading(true);
    reviewsApi.getReviews(entityId, backendType)
      .then((res) => {
        const data = res?.data ?? res;
        const reviews = data?.reviews ?? data?.items ?? (Array.isArray(data) ? data : []);
        const meta = data?.entity ?? {};
        setEntityInfo({
          name: meta.name || meta.firstName || '',
          photo: meta.avatarUrl || meta.profilePhoto || meta.coverImage || '',
          role: type.charAt(0).toUpperCase() + type.slice(1),
          rating: meta.rating ?? 0,
          reviewCount: data?.total ?? reviews.length,
          reviews,
        });
      })
      .catch(() => setEntityInfo(prev => ({ ...prev, reviews: [] })))
      .finally(() => setIsLoading(false));
  }, [entityId, backendType, type]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-screen bg-brand-warm/30 pt-6 md:pt-18 pb-12 md:pb-20 px-4 md:px-6"
    >
      <div className="max-w-4xl mx-auto">
        <button
          onClick={() => router.back()}
          className="flex items-center text-xs md:text-sm font-bold opacity-60 hover:opacity-100 transition-opacity mb-6 md:mb-8"
        >
          <ArrowLeft className="w-4 h-4 mr-2" /> Back
        </button>

        {isLoading ? (
          <div className="flex items-center justify-center py-32">
            <Loader2 className="w-8 h-8 animate-spin text-brand-teal" />
          </div>
        ) : (
          <>
            {/* Profile Header */}
            <div className="glass-card rounded-3xl md:rounded-[48px] p-6 md:p-10 mb-8 md:mb-12 flex flex-col md:flex-row items-center gap-6 md:gap-8 border border-brand-earth/5">
              <div className="relative">
                {entityInfo.photo ? (
                  <img
                    src={entityInfo.photo}
                    alt={entityInfo.name}
                    className="w-24 h-24 md:w-32 md:h-32 rounded-full object-cover border-4 border-white shadow-2xl"
                  />
                ) : (
                  <div className="w-24 h-24 md:w-32 md:h-32 rounded-full bg-brand-warm border-4 border-white shadow-2xl flex items-center justify-center">
                    <MessageSquare className="w-10 h-10 text-brand-earth/20" />
                  </div>
                )}
                <div className="absolute -bottom-2 -right-2 bg-brand-teal text-white p-2 rounded-full shadow-lg">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>

              <div className="text-center md:text-left flex-1">
                <div className="flex items-center justify-center md:justify-start space-x-3 mb-2">
                  <h1 className="font-serif text-2xl md:text-4xl text-brand-earth">{entityInfo.name || 'Profile'}</h1>
                  <span className="px-3 py-1 bg-brand-earth/10 text-brand-earth text-[10px] font-black uppercase tracking-widest rounded-full">
                    {entityInfo.role}
                  </span>
                </div>
                <div className="flex items-center justify-center md:justify-start space-x-6 text-brand-earth/60">
                  <div className="flex items-center">
                    <Star className="w-4 h-4 text-brand-saffron fill-brand-saffron mr-1.5" />
                    <span className="font-bold text-brand-earth">{entityInfo.rating || '—'}</span>
                  </div>
                  <div className="flex items-center">
                    <MessageSquare className="w-4 h-4 mr-1.5" />
                    <span className="font-medium">{entityInfo.reviewCount} Reviews</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Reviews List */}
            <div className="space-y-6 md:space-y-8">
              <h2 className="font-serif text-xl md:text-2xl px-4">All Reviews</h2>

              {entityInfo.reviews.length > 0 ? (
                entityInfo.reviews.map((review) => (
                  <motion.div
                    key={review.id}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                  >
                    <div className="glass-card rounded-3xl md:rounded-[40px] p-5 md:p-8 border border-brand-earth/5 hover:border-brand-teal/20 transition-all">
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
                        <div className="flex items-center space-x-4">
                          <img
                            src={review.reviewer?.avatarUrl || `https://picsum.photos/seed/${review.id}/100/100`}
                            className="w-12 h-12 md:w-14 md:h-14 rounded-full object-cover border-2 border-white shadow-md"
                            alt="reviewer"
                          />
                          <div>
                            <h4 className="font-bold text-sm md:text-base text-brand-earth">
                              {review.reviewer?.firstName
                                ? `${review.reviewer.firstName} ${review.reviewer.lastName || ''}`.trim()
                                : 'Traveler'}
                            </h4>
                            <div className="flex items-center gap-x-3 text-[9px] md:text-[10px] uppercase font-black tracking-widest text-brand-earth/40">
                              <span className="flex items-center">
                                <Calendar className="w-3 h-3 mr-1" />
                                {review.createdAt
                                  ? new Date(review.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                                  : ''}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex space-x-0.5">
                          {[...Array(5)].map((_, i) => (
                            <Star key={i} className={`w-3.5 h-3.5 ${i < review.rating ? 'text-brand-saffron fill-brand-saffron' : 'text-brand-earth/10'}`} />
                          ))}
                        </div>
                      </div>

                      <p className="text-base text-brand-earth/70 leading-relaxed font-medium">
                        {review.comment}
                      </p>

                      {review.reply && (
                        <div className="mt-6 ml-4 md:ml-8 p-4 md:p-6 bg-brand-warm/50 rounded-2xl border-l-4 border-brand-teal">
                          <div className="flex items-center space-x-3 mb-3">
                            <div className="w-8 h-8 bg-brand-teal rounded-full flex items-center justify-center text-white text-xs font-bold">R</div>
                            <div>
                              <span className="text-xs font-bold text-brand-earth">Provider Reply</span>
                              {review.reply.createdAt && (
                                <p className="text-[9px] text-brand-earth/40 font-bold uppercase tracking-widest">
                                  {new Date(review.reply.createdAt).toLocaleDateString()}
                                </p>
                              )}
                            </div>
                          </div>
                          <p className="text-xs text-brand-earth/60 leading-relaxed italic">"{review.reply.text}"</p>
                        </div>
                      )}
                    </div>
                  </motion.div>
                ))
              ) : (
                <div className="text-center py-20 opacity-40">
                  <MessageSquare className="w-12 h-12 mx-auto mb-4" />
                  <p className="font-medium">No reviews yet for this {type}.</p>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}

export default function Reviews() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-brand-teal" />
      </div>
    }>
      <ReviewsContent />
    </Suspense>
  );
}
