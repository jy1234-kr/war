import React, { useState } from 'react';
import { Shield, Swords, Users, Crown, ArrowRight } from 'lucide-react';
import { FactionId } from '../../shared/types';

interface FactionSelectProps {
  onJoin: (nickname: string, factionId: FactionId) => void;
  savedName?: string;
  savedFaction?: FactionId | null;
}

export default function FactionSelect({ onJoin, savedName = '', savedFaction = null }: FactionSelectProps) {
  const [nickname, setNickname] = useState(savedName || '');
  const [selectedFaction, setSelectedFaction] = useState<FactionId | null>(savedFaction);
  const [error, setError] = useState('');

  const factions = [
    {
      id: 'red' as FactionId,
      name: '적군 크루세이더 (Red)',
      color: 'border-red-500 bg-red-950/40 text-red-400 hover:bg-red-950/60',
      activeColor: 'ring-4 ring-red-500 bg-red-950/80 text-red-200 border-red-400',
      desc: '불굴의 힘과 맹렬한 기세를 상징하는 붉은 기사단입니다.',
      icon: Swords
    },
    {
      id: 'blue' as FactionId,
      name: '청군 얼라이언스 (Blue)',
      color: 'border-blue-500 bg-blue-950/40 text-blue-400 hover:bg-blue-950/60',
      activeColor: 'ring-4 ring-blue-500 bg-blue-950/80 text-blue-200 border-blue-400',
      desc: '견고한 단결력과 신비로운 지혜의 장막을 가진 푸른 연맹입니다.',
      icon: Shield
    },
    {
      id: 'green' as FactionId,
      name: '녹군 워든 (Green)',
      color: 'border-emerald-500 bg-emerald-950/40 text-emerald-400 hover:bg-emerald-950/60',
      activeColor: 'ring-4 ring-emerald-500 bg-emerald-950/80 text-emerald-200 border-emerald-400',
      desc: '대지의 숨결을 통제하고 생명력을 수호하는 영원한 순찰단입니다.',
      icon: Users
    },
    {
      id: 'yellow' as FactionId,
      name: '황군 모나크 (Yellow)',
      color: 'border-yellow-500 bg-yellow-950/40 text-yellow-400 hover:bg-yellow-950/60',
      activeColor: 'ring-4 ring-yellow-500 bg-yellow-950/80 text-yellow-200 border-yellow-400',
      desc: '전장의 금빛 영광과 무한한 부를 정복하는 황금의 제국입니다.',
      icon: Crown
    }
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nickname.trim()) {
      setError('닉네임을 입력해주세요!');
      return;
    }
    if (!selectedFaction) {
      setError('함께 경쟁할 세력을 하나 선택해주세요!');
      return;
    }
    setError('');
    onJoin(nickname.trim(), selectedFaction);
  };

  return (
    <div id="lobby-viewport" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-xl select-none overflow-y-auto">
      <form 
        id="lobby-card"
        onSubmit={handleSubmit}
        className="max-w-xl w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 lg:p-8 shadow-2xl space-y-6 my-auto"
      >
        {/* 헤더 */}
        <div id="lobby-header" className="text-center space-y-2">
          <div id="lobby-title-container" className="flex justify-center space-x-2 text-emerald-400 animate-bounce">
            <Swords id="lobby-logo-icon" className="w-8 h-8" />
          </div>
          <h1 id="lobby-title" className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-emerald-400 to-teal-400 bg-clip-text text-transparent">
            세력 전쟁 온라인 (Faction War)
          </h1>
          <p id="lobby-subtitle" className="text-sm text-slate-400">
            실시간 영토 점령 및 거점 건설 경쟁 아레나에 참여하세요!
          </p>
        </div>

        {/* 닉네임 기입 */}
        <div id="nickname-section" className="space-y-2">
          <label id="nickname-label" className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
            플레이어 닉네임 (Nickname)
          </label>
          <input 
            id="nickname-input"
            type="text"
            maxLength={14}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="기사단의 이름을 정해주세요..."
            className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition text-sm font-medium"
          />
        </div>

        {/* 세력 리스트 */}
        <div id="faction-section" className="space-y-3">
          <label id="faction-label" className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
            참여 세력 선택 (Choose Your Faction)
          </label>
          
          <div id="faction-grid" className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {factions.map((f) => {
              const Icon = f.icon;
              const isSelected = selectedFaction === f.id;
              return (
                <button
                  id={`faction-btn-${f.id}`}
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFaction(f.id)}
                  className={`flex flex-col text-left p-4 border rounded-xl transition cursor-pointer ${
                    isSelected ? f.activeColor : f.color
                  }`}
                >
                  <div className="flex items-center space-x-2 mb-1.5">
                    <Icon className="w-4 h-4" />
                    <span className="font-bold text-sm">{f.name}</span>
                  </div>
                  <p className="text-xs opacity-80 leading-relaxed">{f.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p id="lobby-error" className="text-xs text-red-400 font-semibold text-center animate-pulse">
            ⚠️ {error}
          </p>
        )}

        {/* 참여 버튼 */}
        <button
          id="enter-arena-btn"
          type="submit"
          className="w-full flex items-center justify-center space-x-2 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold rounded-xl transition-all shadow-lg hover:shadow-emerald-500/20 active:scale-[0.98] cursor-pointer text-sm"
        >
          <span>영토 대전 참전하기 (Enter Arena)</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
