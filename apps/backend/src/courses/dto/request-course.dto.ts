import { Transform, Type } from 'class-transformer';
import { IsInt, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// Course codes are stored in capitals, e.g. "CCPROG3"
const toCourseCode = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

// A course a student asks to have added. It is saved unverified, and admins
// verify it from the admin Courses page.
export class RequestCourseDto {
  @Transform(toCourseCode)
  @IsString()
  @Matches(/^[A-Z0-9-]{2,20}$/, {
    message:
      'Course code must be 2 to 20 letters, digits or dashes, e.g. CCPROG3',
  })
  code: string;

  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Course name is required' })
  @MaxLength(150)
  name: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  college_id: number;
}
