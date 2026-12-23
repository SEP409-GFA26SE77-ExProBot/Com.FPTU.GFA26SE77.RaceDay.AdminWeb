"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Camera,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Route,
  Upload,
} from "lucide-react";
import { RouteTab } from "@/context/ActiveTabContext";
import { AssignmentBanner } from "@/components/photographer/AssignmentBanner";
import { PhotographerPageHeader } from "@/components/photographer/PhotographerChrome";
import RaceRouteMap, {
  type LiveMapMarker,
} from "@/components/sections/RaceRouteMap";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/button";
import { getCoordinatorMapEvent } from "@/api/coordinator-map";
import { getEventCourse } from "@/api/race-map";
import type { CoordinatorMapEventDto } from "@/dto/coordinator-map.dto";
import type { CourseConfigDto } from "@/dto/race-map.dto";
import {
  normalizeAssignmentStations,
  usePhotographerEvent,
} from "@/hooks/usePhotographerEvent";
import { mapCoordinatorDistance } from "@/lib/coordinator-map.mapper";
import { assignmentDistanceId, limitToAssignedDistance } from "@/lib/staff-assignment";
import { getApiErrorMessage } from "@/lib/error";
import { courseToCheckpoints } from "@/lib/race-map.mapper";
import { useLiveStaffPositions } from "@/app/race-staff/map/use-live-staff-positions";
import { useAuthStore } from "@/stores/auth-store";
import { cn } from "@/lib/utils";

const BROOM_STATION_ID = "duty:broom";

function checkpointColor(type: string) {
  if (type === "start") return "#10B981";
  if (type === "finish" || type === "medical") return "#EF4444";
  if (type === "water") return "#3B82F6";
  if (type === "aid") return "#A16207";
  return "#F59E0B";
}

export default function PhotographerAssignmentsPage() {
  const {
    assignments,
    assignment,
    stations,
    assignedDistanceIds,
    eventId,
    setSelectedEventId,
    loading,
    error,
    reload,
  } = usePhotographerEvent();

  return (
    <RouteTab tab="assignments">
      <div className="mx-auto max-w-6xl space-y-5 px-1 py-2 animate-slide-up">
        <PhotographerPageHeader
          icon={MapPin}
          title="Phân công & Bản đồ"
          description="Xem toàn bộ giải đấu, danh sách các vị trí chụp được Organizer phân công và bản đồ cung đường trực tiếp."
          actions={
            eventId ? (
              <Button
                asChild
                className="min-h-11 bg-cyan-600 text-white hover:bg-cyan-500"
              >
                <Link href="/photographer/upload">
                  <Upload className="size-4" />
                  Tải ảnh lên
                </Link>
              </Button>
            ) : null
          }
        />

        <AssignmentBanner
          assignment={assignment}
          assignments={assignments}
          onSelectEvent={setSelectedEventId}
          loading={loading}
          error={error}
          onRefresh={() => void reload()}
          hideAssignmentsLink
        />

        {/* Danh sách các giải & tất cả vị trí được phân công */}
        {assignments.length > 0 ? (
          <section
            aria-label="Vị trí được phân công"
            className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-base font-extrabold text-foreground">
                  <Camera className="size-4 text-cyan-600 dark:text-cyan-400" />
                  Các vị trí chụp được phân công ({stations.length})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Danh sách các điểm tác nghiệp / checkpoint mà Ban tổ chức phân công cho bạn trên đường chạy.
                </p>
              </div>
              {assignments.length > 1 ? (
                <Badge variant="cyan">{assignments.length} giải đấu</Badge>
              ) : null}
            </div>

            {assignments.length > 1 ? (
              <div className="flex flex-wrap gap-2">
                {assignments.map((ev) => {
                  const active = ev.eventId === eventId;
                  const evStations = normalizeAssignmentStations(ev);
                  return (
                    <button
                      key={ev.eventId}
                      type="button"
                      onClick={() => setSelectedEventId(ev.eventId)}
                      className={cn(
                        "inline-flex min-h-10 items-center gap-2 rounded-xl border px-3.5 py-2 text-left text-xs font-bold transition",
                        active
                          ? "border-cyan-500 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200"
                          : "border-border bg-muted/30 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Calendar className="size-3.5 shrink-0" />
                      <span>{ev.eventName}</span>
                      <span className="rounded-full bg-background px-1.5 py-0.5 text-[10px] tabular-nums text-foreground">
                        {evStations.length} vị trí
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}

            {stations.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
                Organizer chưa gán checkpoint / vị trí cụ thể trên giải này. Bạn vẫn có thể upload ảnh bình thường.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {stations.map((st, idx) => {
                  const isMapCheckpoint = st.stationId.startsWith("map:");
                  return (
                    <article
                      key={`${st.stationId}-${st.stationLabel}-${idx}`}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-muted/25 p-4 transition hover:border-cyan-500/40"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="cyan">{idx === 0 ? "Vị trí chính" : `Vị trí phụ ${idx}`}</Badge>
                          {isMapCheckpoint ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              <MapPin className="size-3" />
                              Gắn bản đồ
                            </span>
                          ) : null}
                        </div>
                        <h3 className="text-sm font-extrabold text-foreground">
                          {st.stationLabel}
                        </h3>
                        {st.stationId ? (
                          <p className="truncate font-mono text-[11px] text-muted-foreground">
                            {st.stationId}
                          </p>
                        ) : null}
                      </div>

                      <p className="text-xs text-muted-foreground">
                        Khu vực tác nghiệp được phân công trong giải đấu.
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        {/* Bản đồ cung đường & điểm chụp trực tiếp */}
        {assignment ? (
          <PhotographerEventMap
            key={assignment.eventId}
            eventId={assignment.eventId}
            eventName={assignment.eventName}
            distanceId={assignmentDistanceId(assignment)}
            assignedLabels={stations.map((s) => s.stationLabel)}
            assignedDistanceIds={assignedDistanceIds}
          />
        ) : null}
      </div>
    </RouteTab>
  );
}

function PhotographerEventMap({
  eventId,
  eventName,
  distanceId,
  assignedLabels,
  assignedDistanceIds,
}: {
  eventId: string;
  eventName: string;
  /** Cự ly được phân công: chỉ hiện bản đồ cự ly này (null = mọi cự ly, phân công cũ). */
  distanceId: string | null;
  assignedLabels: string[];
  assignedDistanceIds: string[];
}) {
  const currentUserId = useAuthStore((s) => s.user?.id);
  const [event, setEvent] = useState<CoordinatorMapEventDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedDistId, setSelectedDistId] = useState("");
  const [courseResult, setCourseResult] = useState<{
    distanceId: string;
    course: CourseConfigDto | null;
    error?: string;
  } | null>(null);
  const [liveFocus, setLiveFocus] = useState<{
    id: string;
    revision: number;
  } | null>(null);
  const [panelTab, setPanelTab] = useState<"checkpoints" | "live">(
    "checkpoints"
  );
  const mapRef = useRef<HTMLDivElement>(null);
  const { positions, error: gpsError } = useLiveStaffPositions(eventId);
  const checkpoints = useMemo(
    () => courseToCheckpoints(courseResult?.course ?? null),
    [courseResult]
  );

  const liveMarkers: LiveMapMarker[] = (positions ?? [])
    .map((person) => ({
      id: person.userId,
      name:
        person.userId === currentUserId ? `${person.name} (tôi)` : person.name,
      role: person.roles
        .map((role) => (role === "photographer" ? "Photographer" : "Race-staff"))
        .join(" · "),
      kind: person.stations.some(({ id }) => id === BROOM_STATION_ID)
        ? ("broom" as const)
        : ("staff" as const),
      station:
        person.stations
          .map(({ id, label }) => {
            if (id === "duty:float") return "Di động";
            if (id === BROOM_STATION_ID) return "Xe chốt đoàn";
            if (label) return label;
            return id.startsWith("map:")
              ? `Checkpoint ${id.split(":").slice(2).join(":")}`
              : id;
          })
          .join(" · ") || "Chưa phân trạm",
      lat: person.latitude,
      lng: person.longitude,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const assignedDistanceKey = assignedDistanceIds.join(",");

  useEffect(() => {
    let active = true;
    getCoordinatorMapEvent(eventId)
      .then((dto) => {
        if (!active) return;
        const allowed = assignedDistanceKey
          ? new Set(assignedDistanceKey.split(",").filter(Boolean))
          : null;
        const scoped = allowed
          ? dto.distances.filter((d) => d.id && allowed.has(d.id.toLowerCase()))
          : limitToAssignedDistance(dto.distances, distanceId);
        const distances =
          scoped.length > 0
            ? scoped
            : limitToAssignedDistance(dto.distances, distanceId);
        setEvent({ ...dto, distances });
        setSelectedDistId(distances.find((d) => d.id)?.id ?? "");
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          getApiErrorMessage(err, "Không tải được danh sách cự ly của giải.")
        );
        setEvent({
          id: eventId,
          name: eventName,
          location: "",
          distances: [],
        });
      });
    return () => {
      active = false;
    };
  }, [eventId, eventName, distanceId, assignedDistanceKey]);

  useEffect(() => {
    if (!selectedDistId) return;
    let active = true;
    getEventCourse(eventId, selectedDistId)
      .then((course) => {
        if (active) setCourseResult({ distanceId: selectedDistId, course });
      })
      .catch((err) => {
        if (active) {
          setCourseResult({
            distanceId: selectedDistId,
            course: null,
            error: getApiErrorMessage(err, "Không tải được cung đường."),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [eventId, selectedDistId]);

  const currentResult =
    courseResult?.distanceId === selectedDistId ? courseResult : null;
  const course = currentResult?.course ?? null;
  const selectedDist = useMemo(() => {
    if (!selectedDistId) return null;
    const distance = event?.distances.find((d) => d.id === selectedDistId) ?? {
      id: selectedDistId,
      name: "Cung đường",
      type: "",
      distanceKm: 0,
    };
    const index =
      event?.distances.findIndex((d) => d.id === selectedDistId) ?? 0;
    return mapCoordinatorDistance(distance, Math.max(0, index), course);
  }, [event, selectedDistId, course]);

  const showCourse =
    Boolean(selectedDist) &&
    Boolean(currentResult) &&
    !currentResult?.error &&
    (selectedDist?.route.length ?? 0) >= 2;

  const courseMessage =
    loadError ??
    currentResult?.error ??
    (!event
      ? "Đang tải dữ liệu bản đồ…"
      : !selectedDist
        ? "Giải này chưa có cự ly nào."
        : !currentResult
          ? "Đang tải cung đường…"
          : selectedDist.route.length < 2
            ? "Cự ly này chưa cấu hình lộ trình trên bản đồ."
            : null);

  return (
    <section
      aria-label="Bản đồ cung đường và vị trí chụp"
      className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-extrabold text-foreground">
            <MapIcon className="size-4 text-cyan-600 dark:text-cyan-400" />
            Bản đồ cung đường &amp; Điểm chụp trực tiếp
          </h2>
          <p className="text-xs text-muted-foreground">
            {event?.location ? `${event.location} · ` : ""}
            {assignedDistanceIds.length > 0
              ? "Chỉ hiển thị cự ly và cung đường bạn được Ban tổ chức phân công tác nghiệp."
              : "Bạn được phân công cơ động toàn giải — theo dõi lộ trình, checkpoint và vị trí tác nghiệp."}
          </p>
        </div>
        {event?.distances.length ? (
          <div className="flex flex-wrap gap-2">
            {event.distances.map((d, idx) => {
              const active = d.id === selectedDist?.id;
              const color = mapCoordinatorDistance(d, idx).color;
              return (
                <Button
                  key={d.id}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setSelectedDistId(d.id ?? "")}
                  className="h-9 gap-1.5"
                  style={
                    active
                      ? { borderColor: color, backgroundColor: `${color}18` }
                      : undefined
                  }
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ background: color, opacity: active ? 1 : 0.5 }}
                  />
                  {d.name || `${d.distanceKm}K`}
                </Button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div ref={mapRef} className="min-w-0 space-y-3">
          {courseMessage ? (
            <div
              role={loadError || currentResult?.error ? "alert" : "status"}
              className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground"
            >
              {courseMessage}
            </div>
          ) : null}

          {showCourse || liveMarkers.length > 0 ? (
            <div className="h-[460px] overflow-hidden rounded-xl border border-border">
              <RaceRouteMap
                route={showCourse && selectedDist ? selectedDist.route : []}
                startPoint={
                  showCourse && selectedDist ? selectedDist.startPoint : undefined
                }
                finishPoint={
                  showCourse && selectedDist ? selectedDist.finishPoint : undefined
                }
                checkpoints={showCourse ? checkpoints : []}
                liveMarkers={liveMarkers}
                liveFocus={liveFocus}
                height="460px"
                routeColor={selectedDist?.color}
              />
            </div>
          ) : (
            <div className="flex h-[320px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/25 text-center">
              <Route className="mb-2 size-8 text-muted-foreground" />
              <p className="text-sm font-semibold text-foreground">
                Chưa có dữ liệu đường chạy để vẽ bản đồ
              </p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                Organizer có thể bổ sung GPX/lộ trình trong phần Cấu hình đường chạy để hiện bản đồ tại đây.
              </p>
            </div>
          )}
        </div>

        <aside className="flex h-[460px] flex-col overflow-hidden rounded-xl border border-border bg-muted/20">
          <div className="flex border-b border-border bg-muted/50 p-1">
            <button
              type="button"
              onClick={() => setPanelTab("checkpoints")}
              className={cn(
                "flex-1 rounded-lg py-1.5 text-xs font-bold transition",
                panelTab === "checkpoints"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Checkpoint ({selectedDist?.checkpoints.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setPanelTab("live")}
              className={cn(
                "flex-1 rounded-lg py-1.5 text-xs font-bold transition",
                panelTab === "live"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Live GPS ({liveMarkers.length})
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {panelTab === "checkpoints" ? (
              !selectedDist?.checkpoints.length ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Chưa có checkpoint trên cự ly này.
                </p>
              ) : (
                <ul className="space-y-2">
                  {selectedDist.checkpoints.map((cp, index) => {
                    const isMine = assignedLabels.some(
                      (lbl) =>
                        lbl.toLowerCase().includes(cp.name.toLowerCase()) ||
                        cp.name.toLowerCase().includes(lbl.toLowerCase())
                    );
                    return (
                      <li
                        key={cp.id}
                        className={cn(
                          "flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-xs",
                          isMine
                            ? "border-cyan-500/50 bg-cyan-500/10"
                            : "border-border bg-card"
                        )}
                      >
                        <span
                          className="flex size-6 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold text-white"
                          style={{ background: checkpointColor(cp.type) }}
                        >
                          {cp.type === "start"
                            ? "S"
                            : cp.type === "finish"
                              ? "F"
                              : index}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-foreground">
                            {cp.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            KM {cp.km}
                            {cp.cutoff ? ` · ${cp.cutoff}` : ""}
                          </p>
                        </div>
                        {isMine ? (
                          <Badge variant="cyan" className="text-[10px]">
                            Vị trí của tôi
                          </Badge>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )
            ) : (
              <div className="space-y-2">
                {gpsError ? (
                  <p role="alert" className="text-xs text-destructive">
                    {gpsError}
                  </p>
                ) : null}
                {!liveMarkers.length ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    {!gpsError &&
                      (positions
                        ? "Chưa có nhân sự nào chia sẻ vị trí."
                        : "Đang kết nối GPS trực tiếp…")}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {liveMarkers.map((person) => (
                      <li key={person.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setLiveFocus((last) => ({
                              id: person.id,
                              revision: (last?.revision ?? 0) + 1,
                            }));
                            mapRef.current?.scrollIntoView({ block: "nearest" });
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-card px-2.5 py-2 text-left text-xs hover:border-cyan-500/40"
                        >
                          <LocateFixed className="size-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-foreground">
                              {person.name}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {person.role} · {person.station}
                            </p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
