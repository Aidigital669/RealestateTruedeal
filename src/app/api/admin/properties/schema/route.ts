import { NextResponse } from 'next/server';
import { getDynamicPropertySchema } from '@/lib/dynamic-property-schema';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { allColumns, extraColumns } = await getDynamicPropertySchema();
    return NextResponse.json({
      success: true,
      totalColumns: allColumns.length,
      extraColumns
    });
  } catch (error: any) {
    console.error('GET /api/admin/properties/schema error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to introspect Property schema' },
      { status: 500 }
    );
  }
}
