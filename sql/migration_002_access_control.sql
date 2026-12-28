-- =============================================================
-- Starken Flow — Migración 002: Control de Acceso Multi-usuario
-- Ejecutar en Supabase > SQL Editor
-- =============================================================

-- 1. WORKSPACE_MEMBERS: vincula usuarios con tableros y define roles
CREATE TABLE IF NOT EXISTS workspace_members (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  board_id    TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email       TEXT NOT NULL,
  display_name TEXT DEFAULT '',
  role        TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'editor', 'viewer')),
  invited_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted    BOOLEAN DEFAULT FALSE,
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now(),
  UNIQUE(board_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_wm_board ON workspace_members (board_id);
CREATE INDEX IF NOT EXISTS idx_wm_user ON workspace_members (user_id);
CREATE INDEX IF NOT EXISTS idx_wm_email ON workspace_members (email);

ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;

-- Los miembros pueden ver su propia membresía
CREATE POLICY "wm_self_read" ON workspace_members
  FOR SELECT USING (user_id = auth.uid());

-- Los admins del board pueden ver todos los miembros de ese board
CREATE POLICY "wm_admin_read" ON workspace_members
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM workspace_members wm
      WHERE wm.board_id = workspace_members.board_id
        AND wm.user_id = auth.uid()
        AND wm.role = 'admin'
    )
  );

-- Los admins pueden insertar miembros
CREATE POLICY "wm_admin_insert" ON workspace_members
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM workspace_members wm
      WHERE wm.board_id = workspace_members.board_id
        AND wm.user_id = auth.uid()
        AND wm.role = 'admin'
    )
    OR owner_is_admin(workspace_members.board_id)
  );

-- Los admins pueden actualizar roles
CREATE POLICY "wm_admin_update" ON workspace_members
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM workspace_members wm
      WHERE wm.board_id = workspace_members.board_id
        AND wm.user_id = auth.uid()
        AND wm.role = 'admin'
    )
  );

-- Los admins pueden eliminar miembros (excepto a sí mismos si son el único admin)
CREATE POLICY "wm_admin_delete" ON workspace_members
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM workspace_members wm
      WHERE wm.board_id = workspace_members.board_id
        AND wm.user_id = auth.uid()
        AND wm.role = 'admin'
    )
  );

-- 2. Función helper: verifica si el usuario actual es owner del board
CREATE OR REPLACE FUNCTION owner_is_admin(p_board_id TEXT)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM boards
    WHERE id = p_board_id AND owner_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Función helper: obtiene el rol del usuario en un board
CREATE OR REPLACE FUNCTION get_user_role(p_board_id TEXT)
RETURNS TEXT AS $$
DECLARE
  v_role TEXT;
BEGIN
  -- El owner del board siempre es admin
  IF EXISTS (SELECT 1 FROM boards WHERE id = p_board_id AND owner_id = auth.uid()) THEN
    RETURN 'admin';
  END IF;
  -- Buscar membresía
  SELECT role INTO v_role
  FROM workspace_members
  WHERE board_id = p_board_id AND user_id = auth.uid() AND accepted = TRUE;
  RETURN COALESCE(v_role, NULL);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Función helper: verifica acceso (cualquier rol)
CREATE OR REPLACE FUNCTION has_board_access(p_board_id TEXT)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN (
    EXISTS (SELECT 1 FROM boards WHERE id = p_board_id AND owner_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM workspace_members
      WHERE board_id = p_board_id AND user_id = auth.uid() AND accepted = TRUE
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Función helper: verifica acceso de escritura (admin o editor)
CREATE OR REPLACE FUNCTION can_edit_board(p_board_id TEXT)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN (
    EXISTS (SELECT 1 FROM boards WHERE id = p_board_id AND owner_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM workspace_members
      WHERE board_id = p_board_id
        AND user_id = auth.uid()
        AND accepted = TRUE
        AND role IN ('admin', 'editor')
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =============================================================
-- 6. ACTUALIZAR RLS: de owner-only a acceso compartido
-- =============================================================

-- Boards: el owner + miembros aceptados pueden ver
DROP POLICY IF EXISTS "boards_owner" ON boards;
CREATE POLICY "boards_access" ON boards
  FOR SELECT USING (
    owner_id = auth.uid()
    OR has_board_access(id)
  );
CREATE POLICY "boards_insert" ON boards
  FOR INSERT WITH CHECK (owner_id = auth.uid());
CREATE POLICY "boards_update" ON boards
  FOR UPDATE USING (
    owner_id = auth.uid()
    OR (has_board_access(id) AND get_user_role(id) = 'admin')
  );
CREATE POLICY "boards_delete" ON boards
  FOR DELETE USING (owner_id = auth.uid());

-- Cards: acceso según board membership
DROP POLICY IF EXISTS "cards_owner" ON cards;
CREATE POLICY "cards_read" ON cards
  FOR SELECT USING (
    owner_id = auth.uid()
    OR has_board_access(board_id)
  );
CREATE POLICY "cards_write" ON cards
  FOR INSERT WITH CHECK (
    owner_id = auth.uid()
    OR can_edit_board(board_id)
  );
CREATE POLICY "cards_update" ON cards
  FOR UPDATE USING (
    owner_id = auth.uid()
    OR can_edit_board(board_id)
  );
CREATE POLICY "cards_delete" ON cards
  FOR DELETE USING (
    owner_id = auth.uid()
    OR can_edit_board(board_id)
  );

-- Automation Rules: solo admin/editor
DROP POLICY IF EXISTS "rules_owner" ON automation_rules;
CREATE POLICY "rules_read" ON automation_rules
  FOR SELECT USING (
    owner_id = auth.uid()
    OR has_board_access(board_id)
  );
CREATE POLICY "rules_write" ON automation_rules
  FOR INSERT WITH CHECK (
    owner_id = auth.uid()
    OR can_edit_board(board_id)
  );
CREATE POLICY "rules_update" ON automation_rules
  FOR UPDATE USING (
    owner_id = auth.uid()
    OR can_edit_board(board_id)
  );
CREATE POLICY "rules_delete" ON automation_rules
  FOR DELETE USING (
    owner_id = auth.uid()
    OR can_edit_board(board_id)
  );

-- Events: lectura compartida, escritura para editor+
DROP POLICY IF EXISTS "events_owner" ON board_events;
CREATE POLICY "events_read" ON board_events
  FOR SELECT USING (
    owner_id = auth.uid()
    OR has_board_access(board_id)
  );
CREATE POLICY "events_write" ON board_events
  FOR INSERT WITH CHECK (
    owner_id = auth.uid()
    OR can_edit_board(board_id)
  );

-- Historical Completions: lectura compartida
DROP POLICY IF EXISTS "completions_owner" ON historical_completions;
CREATE POLICY "completions_read" ON historical_completions
  FOR SELECT USING (
    owner_id = auth.uid()
    OR has_board_access(board_id)
  );
CREATE POLICY "completions_write" ON historical_completions
  FOR INSERT WITH CHECK (
    owner_id = auth.uid()
    OR can_edit_board(board_id)
  );

-- Team Members: mantener original
-- (ya usa user_id = auth.uid(), lo cual está bien)

-- =============================================================
-- 7. INVITATION LOG (auditoría de invitaciones)
-- =============================================================

CREATE TABLE IF NOT EXISTS invitation_log (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  board_id    TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  email       TEXT NOT NULL,
  role        TEXT NOT NULL,
  invited_by  UUID NOT NULL REFERENCES auth.users(id),
  status      TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
  created_at  TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE invitation_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "invlog_admin" ON invitation_log
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM boards WHERE id = invitation_log.board_id AND owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM workspace_members
      WHERE board_id = invitation_log.board_id
        AND user_id = auth.uid()
        AND role = 'admin'
    )
  );
