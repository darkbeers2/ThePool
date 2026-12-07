import { auth } from "@/auth";
import { getPool } from "@/lib/db";
import { gameHasStartedSqlFor } from "@/lib/game-start-time";
import {
  isRevealWindowOpen,
  MAX_ALL_PICKS_PER_PLAYER,
  revealWindowClosedMessage,
  TEMP_ALL_PICKS_WEEKS,
} from "@/lib/pool-week";
import { NextResponse } from "next/server";

export type PlayerPickRow = {
  FK_Player_ID: number;
  FK_Game_ID: string;
  Home_Team_ATS: string | null;
  Away_Team_ATS: string | null;
  Final_Home_Team_Score: number | null;
  Final_Away_Team_Score: number | null;
  Home_Team_Name: string | null;
  Away_Team_Name: string | null;
  FK_Week: number;
  Is_Lock: boolean | null;
  Result: number | null;
  Is_Push: boolean | null;
  Is_Game_Over: boolean | null;
  Player_Name: string;
};

export async function GET() {
  const session = await auth();
  if (!session?.user?.playerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isRevealWindowOpen()) {
    return NextResponse.json(
      { error: revealWindowClosedMessage() },
      { status: 403 },
    );
  }

  try {
    const pool = getPool();
    const weeks = [...TEMP_ALL_PICKS_WEEKS];
    const { rows } = await pool.query<PlayerPickRow>(
      `SELECT pp."FK_Player_ID", pp."FK_Game_ID",
              pp."Home_Team_ATS"::text, pp."Away_Team_ATS"::text,
              pp."Final_Home_Team_Score", pp."Final_Away_Team_Score",
              pp."Home_Team_Name", pp."Away_Team_Name", e."FK_Week",
              pp."Is_Lock", pp."Result", pp."Is_Push", pp."Is_Game_Over",
              pl."Player_Name"
       FROM public."PlayerPick" pp
       INNER JOIN public."Players" pl ON pl."Player_ID" = pp."FK_Player_ID"
       INNER JOIN public."Events" e ON e."Game_ID" = pp."FK_Game_ID"
       WHERE e."FK_Week" = ANY($1::int[])
         AND ${gameHasStartedSqlFor("e")}
       ORDER BY pl."Player_Name" ASC, e."Game_Start_Time" ASC,
                pp."Home_Team_Name" ASC`,
      [weeks],
    );
    return NextResponse.json({
      weeks,
      maxPicks: MAX_ALL_PICKS_PER_PLAYER,
      picks: rows,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}
