import React, { useState, useEffect, useRef } from 'react';
import { 
  Shield, Swords, Coins, TreePine, Pickaxe, Send, Crown, Info, RefreshCw, LifeBuoy, AlertTriangle
} from 'lucide-react';
import { FactionId, FactionInfo, ChatMessage, BuildingType, Player } from '../../shared/types';

interface GameUIProps {
  localPlayer: Player | null;
  factions: Record<FactionId, FactionInfo>;
  chats: ChatMessage[];
  territoryCounts: Record<FactionId, number>;
  onSendChat: (content: string, channel: 'global' | 'faction') => void;
  onSelectBuild: (type: BuildingType | null) => void;
  activeBuildType: BuildingType | null;
  onAdminCommand: (command: string, args?: any) => void;
}

export default function GameUI({
  localPlayer,
  factions,
  chats,
  territoryCounts,
  onSendChat,
  onSelectBuild,
  activeBuildType,
  onAdminCommand,
}: GameUIProps) {
  const [chatInput, setChatInput] = useState('');
  const [chatTab, setChatTab] = useState<'global' | 'faction'>('global');
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chats]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput.trim(), chatTab);
    setChatInput('');
  };

  const getFactionBadgeColor = (fId: FactionId | null) => {
    switch (fId) {
      case 'red': return 'bg-red-500/20 text-red-400 border border-red-500/30';
      case 'blue': return 'bg-blue-500/20 text-blue-400 border border-blue-500/30';
      case 'green': return 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
      case 'yellow': return 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30';
      default: return 'bg-slate-500/20 text-slate-400 border border-slate-500/30';
    }
  };

  const getFactionText = (fId: FactionId | null) => {
    switch (fId) {
      case 'red': return '적군 크루세이더';
      case 'blue': return '청군 얼라이언스';
      case 'green': return '녹군 워든';
      case 'yellow': return '황군 모나크';
      default: return '무소속 기사';
    }
  };

  const filteredChats = chats.filter(c => {
    if (chatTab === 'global') return c.channel === 'global';
    return c.channel === 'faction' && c.faction === localPlayer?.faction;
  });

  return (
    <div id="game-hud-container" className="absolute inset-0 pointer-events-none z-20 flex flex-col justify-between p-4">
      {/* 1. 상단 정보 바 (전체 세력 점수판 및 아군 자원) */}
      <div id="hud-top-bar" className="flex flex-col md:flex-row justify-between items-start gap-3 w-full pointer-events-auto">
        {/* 점수판 */}
        <div id="leaderboard-panel" className="bg-slate-950/95 backdrop-blur-md border border-slate-800 rounded-xl p-3 shadow-xl flex items-center space-x-4">
          <div id="leaderboard-title" className="flex items-center space-x-1 text-slate-400 text-xs font-bold font-mono">
            <Crown className="w-3.5 h-3.5 text-yellow-500" />
            <span>RANKINGS</span>
          </div>
          <div id="leaderboard-items" className="flex items-center gap-3">
            {(['red', 'blue', 'green', 'yellow'] as FactionId[]).map(fId => {
              const fac = factions[fId];
              const tCount = territoryCounts[fId] || 0;
              const isLocalFaction = localPlayer?.faction === fId;
              return (
                <div 
                  id={`board-f-${fId}`}
                  key={fId} 
                  className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                    fId === 'red' ? 'border-red-500/20 bg-red-950/20 text-red-400' :
                    fId === 'blue' ? 'border-blue-500/20 bg-blue-950/20 text-blue-400' :
                    fId === 'green' ? 'border-emerald-500/20 bg-emerald-950/20 text-emerald-400' :
                    'border-yellow-500/20 bg-yellow-950/20 text-yellow-400'
                  } ${isLocalFaction ? 'ring-2 ring-white/50' : ''}`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                  <span className="uppercase">{fId}:</span>
                  <span className="font-mono text-slate-100">{fac.score}점</span>
                  <span className="text-[10px] opacity-60">({tCount}칸)</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 아군 세력 기지 공용 창고 자원 (우리 세력 전용) */}
        {localPlayer?.faction && (
          <div id="faction-vault" className="bg-slate-950/95 backdrop-blur-md border border-slate-800 rounded-xl p-3 shadow-xl space-y-1.5 self-end md:self-auto">
            <div id="vault-header" className="flex items-center space-x-1 text-xs font-bold text-emerald-400">
              <Shield className="w-3.5 h-3.5" />
              <span>{getFactionText(localPlayer.faction)} 공용 창고</span>
            </div>
            <div id="vault-items" className="flex items-center space-x-4 text-xs font-mono">
              <div id="vault-wood" className="flex items-center space-x-1 text-slate-300">
                <TreePine className="w-3.5 h-3.5 text-emerald-500" />
                <span>Wood:</span>
                <span className="text-slate-100 font-bold">{factions[localPlayer.faction].wood}</span>
              </div>
              <div id="vault-stone" className="flex items-center space-x-1 text-slate-300">
                <Pickaxe className="w-3.5 h-3.5 text-slate-400" />
                <span>Stone:</span>
                <span className="text-slate-100 font-bold">{factions[localPlayer.faction].stone}</span>
              </div>
              <div id="vault-gold" className="flex items-center space-x-1 text-slate-300">
                <Coins className="w-3.5 h-3.5 text-yellow-500" />
                <span>Gold:</span>
                <span className="text-slate-100 font-bold">{factions[localPlayer.faction].gold}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. 하단 UI (플레이어 스탯, 건물 슬롯 배치, 및 채팅창) */}
      <div id="hud-bottom-row" className="flex flex-col lg:flex-row justify-between items-end gap-4 w-full mt-auto">
        
        {/* 플레이어 개인 프로필 스탯 */}
        <div id="player-profile-panel" className="bg-slate-950/95 backdrop-blur-md border border-slate-800 rounded-xl p-4 shadow-xl w-72 pointer-events-auto space-y-3">
          <div id="profile-header" className="flex items-center justify-between">
            <span id="profile-name" className="text-sm font-bold text-slate-100">{localPlayer?.name || '기사'}</span>
            <span id="profile-badge" className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${getFactionBadgeColor(localPlayer?.faction)}`}>
              {getFactionText(localPlayer?.faction)}
            </span>
          </div>

          <div id="profile-stats-grid" className="grid grid-cols-3 gap-2 text-center text-xs font-mono">
            <div id="pstat-hp" className="p-1.5 bg-slate-900 rounded-lg border border-slate-800">
              <div className="text-[10px] text-slate-500">체력</div>
              <div className="font-bold text-emerald-400">{localPlayer?.health} / {localPlayer?.maxHealth}</div>
            </div>
            <div id="pstat-kills" className="p-1.5 bg-slate-900 rounded-lg border border-slate-800">
              <div className="text-[10px] text-slate-500">Kills</div>
              <div className="font-bold text-amber-500">{localPlayer?.kills || 0}</div>
            </div>
            <div id="pstat-deaths" className="p-1.5 bg-slate-900 rounded-lg border border-slate-800">
              <div className="text-[10px] text-slate-500">Deaths</div>
              <div className="font-bold text-rose-500">{localPlayer?.deaths || 0}</div>
            </div>
          </div>

          {/* 소지품 개인 금화 */}
          <div id="pstat-gold-vault" className="flex items-center justify-between text-xs font-mono bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-800/60">
            <span className="text-slate-500 flex items-center space-x-1">
              <Coins className="w-3.5 h-3.5 text-yellow-500" />
              <span>개인 전리품 골드:</span>
            </span>
            <span className="font-bold text-yellow-400">+{localPlayer?.inventory.gold || 0} G</span>
          </div>
        </div>

        {/* 대전 전술 건물 건설 바 */}
        <div id="construction-bar" className="bg-slate-950/95 backdrop-blur-md border border-slate-800 rounded-xl p-3 shadow-xl pointer-events-auto flex flex-col items-center gap-2">
          <div id="const-title" className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">방어 및 채굴 전술 건물 건설 슬롯</div>
          <div id="const-slots" className="flex items-center gap-2">
            {[
              { id: 'gold_mine' as BuildingType, name: '금광소', cost: '150W / 100S', desc: '주기적 금화 생성' },
              { id: 'wood_camp' as BuildingType, name: '벌목소', cost: '100W / 50S', desc: '나무 & 자갈 수급' },
              { id: 'guard_tower' as BuildingType, name: '경비탑', cost: '200W / 200S / 50G', desc: '강력한 정면 요새' },
              { id: 'wall' as BuildingType, name: '수호벽', cost: '50W / 50S', desc: '길목 및 시야 차단 벽' },
            ].map(b => {
              const isActive = activeBuildType === b.id;
              return (
                <button
                  id={`build-slot-${b.id}`}
                  key={b.id}
                  onClick={() => onSelectBuild(isActive ? null : b.id)}
                  className={`relative p-2 rounded-xl border text-center transition flex flex-col items-center w-24 cursor-pointer select-none ${
                    isActive 
                    ? 'bg-emerald-500 border-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20' 
                    : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span className="font-bold text-xs">{b.name}</span>
                  <span className="text-[9px] opacity-75 mt-0.5">{b.cost}</span>
                  <div className="absolute bottom-full mb-2 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-[9px] text-slate-400 hidden group-hover:block whitespace-nowrap">
                    {b.desc}
                  </div>
                </button>
              );
            })}
          </div>
          {activeBuildType && (
            <div id="const-active-guide" className="text-[10px] text-emerald-400 flex items-center space-x-1 font-semibold animate-pulse mt-1">
              <Info className="w-3 h-3" />
              <span>맵상 아군 색상 타일을 터치(클릭)하여 건설을 배치하세요! (우클릭/ESC로 취소)</span>
            </div>
          )}
        </div>

        {/* 멀티플레이 무전 채팅창 */}
        <div id="chat-widget" className="bg-slate-950/95 backdrop-blur-md border border-slate-800 rounded-xl p-3 shadow-xl w-80 h-48 pointer-events-auto flex flex-col justify-between">
          <div id="chat-tabs" className="flex border-b border-slate-900 pb-1.5 mb-1.5 gap-2 text-xs">
            <button
              id="chat-tab-global"
              onClick={() => setChatTab('global')}
              className={`pb-1 font-semibold px-1 cursor-pointer ${chatTab === 'global' ? 'border-b-2 border-emerald-400 text-emerald-400' : 'text-slate-500'}`}
            >
              전체 (Global)
            </button>
            <button
              id="chat-tab-faction"
              onClick={() => setChatTab('faction')}
              className={`pb-1 font-semibold px-1 cursor-pointer ${chatTab === 'faction' ? 'border-b-2 border-emerald-400 text-emerald-400' : 'text-slate-500'}`}
            >
              세력 무전 (Faction)
            </button>
          </div>

          <div id="chat-logs" className="flex-1 overflow-y-auto space-y-1.5 pr-1 select-text">
            {filteredChats.map(c => (
              <div id={`chat-line-${c.id}`} key={c.id} className="text-[11px] leading-normal">
                <span className={`font-bold mr-1 ${
                  c.senderId === 'system' ? 'text-teal-400' : 
                  c.faction === 'red' ? 'text-red-400' :
                  c.faction === 'blue' ? 'text-blue-400' :
                  c.faction === 'green' ? 'text-emerald-400' :
                  c.faction === 'yellow' ? 'text-yellow-400' : 'text-slate-400'
                }`}>
                  [{c.senderName}]:
                </span>
                <span className="text-slate-300">{c.content}</span>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <form id="chat-form" onSubmit={handleChatSubmit} className="flex gap-1.5 mt-2">
            <input
              id="chat-input"
              type="text"
              maxLength={100}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={chatTab === 'global' ? '전체 메시지를 보내세요...' : '아군 무전을 입력하세요...'}
              className="flex-1 bg-slate-900 border border-slate-800 text-[11px] px-2 py-1.5 rounded focus:outline-none focus:border-slate-700 placeholder-slate-600 text-slate-100"
            />
            <button id="chat-send-btn" type="submit" className="bg-slate-900 border border-slate-800 hover:border-slate-700 px-2.5 rounded text-emerald-400 cursor-pointer">
              <Send className="w-3 h-3" />
            </button>
          </form>
        </div>
      </div>

      {/* 3. 우측 중간: 개발/관리자 디버그 패널 */}
      <div id="debug-admin-panel" className="absolute right-4 top-20 pointer-events-auto flex flex-col gap-2">
        <button
          id="admin-reset-btn"
          onClick={() => {
            if (confirm('서버의 데이터베이스 및 모든 세력 영토를 초기화하시겠습니까?')) {
              onAdminCommand('reset_world');
            }
          }}
          className="flex items-center space-x-1 px-2.5 py-1.5 bg-rose-950/80 hover:bg-rose-900 text-rose-400 border border-rose-500/30 text-[10px] font-bold rounded-lg cursor-pointer shadow-lg"
        >
          <RefreshCw className="w-3 h-3" />
          <span>서버 하드 리셋</span>
        </button>

        <button
          id="admin-res-btn"
          onClick={() => onAdminCommand('give_resources')}
          className="flex items-center space-x-1 px-2.5 py-1.5 bg-slate-950/80 hover:bg-slate-900 text-slate-400 border border-slate-800 text-[10px] font-bold rounded-lg cursor-pointer shadow-lg"
        >
          <LifeBuoy className="w-3 h-3 text-emerald-500" />
          <span>세력자원 +2000 (개발용)</span>
        </button>

        <button
          id="admin-heal-btn"
          onClick={() => onAdminCommand('god_heal')}
          className="flex items-center space-x-1 px-2.5 py-1.5 bg-slate-950/80 hover:bg-slate-900 text-slate-400 border border-slate-800 text-[10px] font-bold rounded-lg cursor-pointer shadow-lg"
        >
          <AlertTriangle className="w-3 h-3 text-amber-500" />
          <span>신성 치유 (God Heal)</span>
        </button>
      </div>
    </div>
  );
}
