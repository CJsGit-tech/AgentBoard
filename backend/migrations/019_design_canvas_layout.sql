-- The canvas groups screens by kind and draws them at their own size; components are grouped by category.
ALTER TABLE design_components ADD COLUMN category text NOT NULL DEFAULT 'General';
ALTER TABLE design_screens ADD COLUMN kind text NOT NULL DEFAULT 'Layout'
    CHECK (kind IN ('Layout', 'Form', 'Drawer', 'Modal', 'Overlay'));
ALTER TABLE design_screens ADD COLUMN width integer NOT NULL DEFAULT 1280 CHECK (width BETWEEN 240 AND 3840);
ALTER TABLE design_screens ADD COLUMN height integer NOT NULL DEFAULT 800 CHECK (height BETWEEN 240 AND 4000);
