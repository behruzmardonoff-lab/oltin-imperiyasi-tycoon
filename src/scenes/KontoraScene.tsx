import { useRef, useState, type MouseEvent } from 'react';
import {
  ArrowLeft,
  BadgeDollarSign,
  Compass,
  Lock,
  Truck,
  Users,
} from 'lucide-react';
import { SPRITES } from '@/assets/sprites';
import {
  balance,
  getKontoraMultipliers,
  getKontoraRoomUpgradeCost,
  type KontoraRoomId,
} from '@/core';
import { useGameStore } from '@/store';
import { formatMoney } from '@/utils/format';
import { emitBurst, emitFloatingText } from '@/utils/fxBus';

export function KontoraScene() {
  const game = useGameStore((s) => s.game);
  const setActiveScene = useGameStore((s) => s.setActiveScene);
  const upgradeKontoraRoom = useGameStore((s) => s.upgradeKontoraRoom);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<KontoraRoomId>('geologists');
  const [popRoom, setPopRoom] = useState<KontoraRoomId | null>(null);
  const mult = getKontoraMultipliers(game);

  const rooms: Array<{
    id: KontoraRoomId;
    titleUz: string;
    subtitleUz: string;
    level: number;
    maxLevel: number;
    icon: typeof Compass;
    accent: string;
    pulseColor: string;
    hotspot: { x: number; y: number };
    stats: string[];
  }> = [
    {
      id: 'geologists',
      titleUz: 'Geologlar',
      subtitleUz: 'Razvedka va boy tomirlar',
      level: game.kontora.geologistsLevel,
      maxLevel: balance.kontora.rooms.geologists.maxLevel,
      icon: Compass,
      accent: 'text-sky-400 bg-sky-500/20',
      pulseColor: 'bg-sky-400 shadow-[0_0_8px_#38bdf8]',
      hotspot: { x: 36, y: 34 },
      stats: [
        `Razvedka tezligi: x${mult.surveySpeedMultiplier.toFixed(2)}`,
        `Boy tomir ehtimoli: ${Math.round(mult.richVeinChance * 100)}%`,
      ],
    },
    {
      id: 'managers',
      titleUz: 'Menejerlar',
      subtitleUz: 'Stansiyalarni avtomatlashtirish',
      level: game.kontora.managersLevel,
      maxLevel: balance.kontora.rooms.managers.maxLevel,
      icon: Users,
      accent: 'text-amber-400 bg-amber-500/20',
      pulseColor: 'bg-amber-400 shadow-[0_0_8px_#fbbf24]',
      hotspot: { x: 69, y: 46 },
      stats: [
        game.kontora.managersLevel === 0
          ? 'Avtomatlashtirish: Qulflangan'
          : `Faol bosqich: ${
              balance.kontora.rooms.managers.automationUnlocks[
                Math.min(
                  game.kontora.managersLevel - 1,
                  balance.kontora.rooms.managers.automationUnlocks.length - 1,
                )
              ]?.labelUz
            }`,
        `Global samaradorlik: x${mult.globalEfficiencyMultiplier.toFixed(2)}`,
      ],
    },
    {
      id: 'logistics',
      titleUz: 'Logistika',
      subtitleUz: 'Dala → Baza → Lab tashish',
      level: game.kontora.logisticsLevel,
      maxLevel: balance.kontora.rooms.logistics.maxLevel,
      icon: Truck,
      accent: 'text-orange-400 bg-orange-500/20',
      pulseColor: 'bg-orange-400 shadow-[0_0_8px_#fb923c]',
      hotspot: { x: 25, y: 72 },
      stats: [
        `Yuk mashinalari: ${mult.truckCount} ta • Sig'im: ${mult.truckCapacity}`,
        `Tashish tezligi: ${Math.round(mult.truckSpeed)} km/s`,
      ],
    },
    {
      id: 'sales',
      titleUz: "Sotuv bo'limi",
      subtitleUz: 'Oltin narxi va shartnomalar',
      level: game.kontora.salesLevel,
      maxLevel: balance.kontora.rooms.sales.maxLevel,
      icon: BadgeDollarSign,
      accent: 'text-emerald-400 bg-emerald-500/20',
      pulseColor: 'bg-emerald-400 shadow-[0_0_8px_#4ade80]',
      hotspot: { x: 74, y: 76 },
      stats: [
        `Oltin narx multiplikatori: x${mult.salesPriceMultiplier.toFixed(2)}`,
        game.kontora.salesBonusActive
          ? 'Maxsus shartnoma bonusi: FAOL (+25%)'
          : 'Davriy shartnoma bonusi: +25%',
      ],
    },
  ];

  const handleRoomUpgrade = (
    room: (typeof rooms)[number],
    e: MouseEvent,
  ) => {
    e.stopPropagation();
    const res = upgradeKontoraRoom(room.id);
    if (res.ok) {
      setPopRoom(room.id);
      setTimeout(() => setPopRoom((prev) => (prev === room.id ? null : prev)), 280);
      emitBurst('gold', e.clientX, e.clientY, 14);
      emitFloatingText(
        room.level === 0 ? 'OCHILDI! ★' : `Lv.${room.level + 1} ★`,
        e.clientX,
        e.clientY - 16,
        '#fde047',
        1.15,
      );
      const box = canvasRef.current?.getBoundingClientRect();
      if (box) {
        const hx = box.left + (room.hotspot.x / 100) * box.width;
        const hy = box.top + (room.hotspot.y / 100) * box.height;
        emitBurst('gold', hx, hy, 12);
      }
    }
  };

  // Show selected room first for one-hand thumb convenience, followed by the rest
  const orderedRooms = [
    ...rooms.filter((r) => r.id === selectedRoom),
    ...rooms.filter((r) => r.id !== selectedRoom),
  ];

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-slate-950">
      {/* Cutaway HQ Isometric Visual Canvas with 4 Interactive Room Hotspots */}
      <div
        ref={canvasRef}
        className="relative h-[275px] shrink-0 overflow-hidden border-b border-amber-500/30 bg-slate-900"
      >
        <img
          src={SPRITES.kontoraInteriorBg}
          alt="Oltin Imperiyasi Kontora"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_59%] select-none"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/75 via-transparent to-slate-950/75" />

        {/* Overlay Header */}
        <div className="absolute inset-x-2.5 top-2 z-20 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveScene('world_map')}
            className="flex items-center gap-1 rounded-xl border border-slate-600/70 bg-slate-950/85 px-2.5 py-1.5 text-xs font-bold text-slate-100 shadow-lg backdrop-blur-sm active:scale-95"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-amber-400" />
            Xarita
          </button>
          <span className="rounded-full border border-amber-400/40 bg-slate-950/85 px-3 py-1 text-[11px] font-extrabold text-amber-300 shadow-lg backdrop-blur-sm">
            3. Kontora (Bosh Ofis)
          </span>
        </div>

        {/* 4 Interactive Room Hotspots overlaid directly on the cutaway rooms */}
        {rooms.map((room) => {
          const isLocked = room.level === 0;
          const isSelected = room.id === selectedRoom;
          const Icon = room.icon;

          return (
            <button
              key={`hotspot-${room.id}`}
              type="button"
              onClick={() => setSelectedRoom(room.id)}
              style={{ left: `${room.hotspot.x}%`, top: `${room.hotspot.y}%` }}
              className={`absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition active:scale-95 ${
                popRoom === room.id ? 'squash-pop' : ''
              } ${isSelected ? 'scale-105' : 'opacity-95 hover:scale-105'}`}
            >
              <div
                className={`relative flex items-center gap-1 rounded-full border px-2 py-1 shadow-lg backdrop-blur-sm ${
                  isSelected
                    ? 'border-amber-300 bg-amber-500 text-slate-950 shadow-amber-500/40'
                    : isLocked
                      ? 'border-slate-500/80 bg-slate-950/90 text-slate-300'
                      : 'border-amber-400/60 bg-slate-950/90 text-white'
                }`}
              >
                {/* Blinking Monitor / Activity Pulse LED inside unlocked rooms */}
                {!isLocked && (
                  <span
                    className={`status-pulse-dot h-2 w-2 shrink-0 rounded-full ${room.pulseColor}`}
                  />
                )}
                {isLocked ? (
                  <Lock className="h-3 w-3 shrink-0" />
                ) : (
                  <Icon className="h-3 w-3 shrink-0" />
                )}
                <span className="whitespace-nowrap text-[10px] font-extrabold">
                  {room.titleUz}
                </span>
              </div>
              <span
                className={`mt-0.5 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[9px] font-black shadow ${
                  isLocked
                    ? 'border-slate-600/80 bg-slate-950/90 text-slate-300'
                    : 'border-emerald-400/60 bg-slate-950/90 text-emerald-300'
                }`}
              >
                {isLocked ? 'Qulflangan' : `Lv.${room.level}`}
              </span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Unlock / Upgrade Controls Below */}
      <div className="no-scrollbar flex-1 space-y-2.5 overflow-y-auto p-3">
        {orderedRooms.map((room) => {
          const Icon = room.icon;
          const cost = getKontoraRoomUpgradeCost(game, room.id);
          const isLocked = room.level === 0;
          const isMaxed = cost === null;
          const canAfford = cost !== null && game.cash >= cost;
          const isSelected = room.id === selectedRoom;

          return (
            <div
              key={room.id}
              onClick={() => setSelectedRoom(room.id)}
              className={`rounded-2xl border p-3 transition ${
                isSelected
                  ? 'gold-card'
                  : isLocked
                    ? 'border-slate-700/80 bg-slate-900/70'
                    : 'metallic-panel border-slate-600/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      isLocked ? 'bg-slate-800 text-slate-500' : room.accent
                    }`}
                  >
                    {isLocked ? (
                      <Lock className="h-5 w-5" />
                    ) : (
                      <Icon className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-sm font-extrabold text-white">
                        {room.titleUz}
                      </h2>
                      <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                        {isLocked
                          ? 'Qulflangan'
                          : `Lv.${room.level}/${room.maxLevel}`}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400">
                      {room.subtitleUz}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-2.5 space-y-1 rounded-xl bg-slate-950/75 px-2.5 py-2 text-[11px] text-slate-200">
                {room.stats.map((line) => (
                  <p key={line} className="font-medium">
                    • {line}
                  </p>
                ))}
              </div>

              <button
                type="button"
                disabled={isMaxed}
                onClick={(e) => handleRoomUpgrade(room, e)}
                className={`mt-2.5 w-full rounded-xl py-2.5 text-xs font-extrabold transition active:scale-95 ${
                  isMaxed
                    ? 'bg-slate-800 text-slate-500'
                    : isLocked
                      ? canAfford
                        ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                        : 'border border-amber-500/40 bg-slate-900 text-amber-300'
                      : canAfford
                        ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                        : 'border border-slate-700 bg-slate-800 text-slate-300'
                }`}
              >
                {isMaxed
                  ? 'Maksimal daraja (MAX)'
                  : isLocked
                    ? `Bo'limni ochish (${formatMoney(cost)})`
                    : `Kuchaytirish Lv.${room.level + 1} (${formatMoney(cost)})`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
