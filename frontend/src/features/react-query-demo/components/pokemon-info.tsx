'use client';

import { useState } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { pokemonOptions } from '../api/queries';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  SurvaiPanel,
  SurvaiPanelBody,
  SurvaiPanelFooter,
  SurvaiPanelHeader,
  brandCtaClass,
  quietActionClass
} from '@/components/survai-panel';
import { cn } from '@/lib/utils';

const POKEMON_IDS = [25, 1, 4, 7, 6, 150, 133, 39, 143, 94];

export function PokemonInfo() {
  const [pokemonId, setPokemonId] = useState(25);
  const { data } = useSuspenseQuery(pokemonOptions(pokemonId));

  return (
    <div className='space-y-3'>
      <SurvaiPanel>
        <SurvaiPanelHeader
          title='Pick a Pokemon'
          subtitle='Each selection triggers useSuspenseQuery — cached results are instant, new fetches show the Suspense fallback.'
        />
        <SurvaiPanelBody>
          <div className='flex flex-wrap gap-2'>
            {POKEMON_IDS.map((id) => (
              <Button
                key={id}
                className={cn(
                  'rounded-lg',
                  pokemonId === id ? brandCtaClass : quietActionClass
                )}
                variant={pokemonId === id ? 'default' : 'outline'}
                onClick={() => setPokemonId(id)}
              >
                #{id}
              </Button>
            ))}
          </div>
        </SurvaiPanelBody>
      </SurvaiPanel>

      <SurvaiPanel>
        <SurvaiPanelHeader
          title={data.name}
          subtitle={`Height: ${data.height / 10}m · Weight: ${data.weight / 10}kg`}
          badge={
            <div className='flex flex-wrap gap-1'>
              {data.types.map(({ type }) => (
                <Badge
                  key={type.name}
                  className='rounded-lg border border-foreground/20 bg-brand font-mono text-[10px] font-semibold uppercase tracking-wide text-brand-foreground'
                >
                  {type.name}
                </Badge>
              ))}
            </div>
          }
        />
        <SurvaiPanelBody>
          <div className='flex flex-col items-center gap-6 sm:flex-row'>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={data.sprites.front_shiny}
              alt={data.name}
              width={160}
              height={160}
              className='rounded-lg border border-foreground/15 bg-muted/50'
            />
            <div className='flex-1 space-y-3'>
              {data.stats.map((s) => (
                <div key={s.stat.name} className='space-y-1'>
                  <div className='flex justify-between text-sm'>
                    <span className='font-mono text-[11px] uppercase tracking-wide text-muted-foreground'>
                      {s.stat.name}
                    </span>
                    <span className='font-mono text-sm font-semibold tabular-nums'>
                      {s.base_stat}
                    </span>
                  </div>
                  <Progress
                    value={Math.min(s.base_stat, 150) / 1.5}
                    className='h-2 rounded-lg'
                  />
                </div>
              ))}
            </div>
          </div>
        </SurvaiPanelBody>
        <SurvaiPanelFooter>
          <p className='font-mono text-[11px] uppercase tracking-wide text-muted-foreground'>
            Data from PokeAPI · Prefetched on server, hydrated on client
          </p>
        </SurvaiPanelFooter>
      </SurvaiPanel>
    </div>
  );
}
