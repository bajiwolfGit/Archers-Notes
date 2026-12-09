INSERT INTO colleges (name) VALUES ('College of Computer Studies') ON CONFLICT (name) DO NOTHING;

INSERT INTO courses (college_id, code, name, is_verified)
SELECT c.college_id, v.code, v.name, true
FROM colleges c,
     (VALUES
        ('STALGCM', 'Algorithms and Complexity'),
        ('CSARCH2', 'Computer Architecture 2'),
        ('CS1130', 'Introduction to Computing'),
        ('DATA103', 'Database Systems'),
        ('STSWENG', 'Software Engineering')
     ) AS v(code, name)
WHERE c.name = 'College of Computer Studies'
ON CONFLICT (code) DO NOTHING;
