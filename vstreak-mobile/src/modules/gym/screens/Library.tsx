import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { ExerciseRow } from '@/modules/gym/components/ExerciseRow';
import { RepDbCredit } from '@/modules/gym/components/RepDbCredit';
import { useExerciseList } from '@/modules/gym/hooks/useExerciseList';
import { href } from '@/modules/gym/href';
import { Button } from '@/ui/Button';
import { ChipRow } from '@/ui/ChipRow';
import { ListScreen } from '@/ui/ListScreen';
import { SearchField } from '@/ui/SearchField';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

/** The exercise picker for logging. */
export function Library() {
  const styles = useStyles();
  const router = useRouter();
  const list = useExerciseList();

  return (
    <ListScreen
      inStack
      data={list.visible}
      keyExtractor={(e) => e.id}
      renderItem={(e, index) => (
        <ExerciseRow
          exercise={e}
          regions={list.regions}
          position={{ first: index === 0, last: index === list.visible.length - 1 }}
          onPress={() => router.replace(href(`/gym/log?exerciseId=${e.id}`))}
        />
      )}
      header={
        <Button title="Add custom exercise" variant="ghost" onPress={() => router.push(href('/gym/exercise/new'))} />
      }
      search={(onFocus) => (
        <View style={styles.search}>
          <SearchField value={list.query} onChangeText={list.setQuery} onFocus={onFocus} placeholder="Search exercises" />
          <ChipRow label="Equipment" options={list.filters} value={list.filter} onChange={list.setFilter} />
        </View>
      )}
      footer={<RepDbCredit />}
      empty={
        <Text tone="muted" style={styles.empty}>
          {list.loading ? 'Loading exercises…' : 'No exercises match your search.'}
        </Text>
      }
    />
  );
}

const useStyles = createStyles(() => ({
  search: { gap: theme.spacing.sm },
  empty: { textAlign: 'center', paddingVertical: theme.spacing.lg },
}));
